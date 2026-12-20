import { mkdtempSync, statfsSync } from "node:fs";
import { join } from "node:path";
import type { Journal } from "@night-typist/application";
import { z } from "zod";
import type { Target } from "./config.ts";
import { Misconfiguration, requestJson } from "./failures.ts";
import { remoteGit } from "./git-workbench/index.ts";
import { githubForge } from "./github-forge/index.ts";
import { removeTemporary } from "./housekeeping.ts";
import { command } from "./process.ts";
import { witnessCli } from "./witness-cli/index.ts";
import { type Interpreters, missingPython, surveyedPython } from "./witness-cli/python.ts";

function requireCheck(ok: unknown, reason: string) {
  if (!ok) throw new Misconfiguration(reason);
}
const commit = z.object({ sha: z.string() });
const checkPage = z.object({
  check_runs: z.array(z.object({ app: z.object({ slug: z.string().optional() }).nullish() })),
});

type Github = (path: string) => Promise<unknown>;
async function hasSonarRun(github: Github, repo: string, sha: string) {
  for (let page = 1; ; page++) {
    const path = `${repo}/commits/${encodeURIComponent(sha)}/check-runs?filter=all&per_page=100&page=${page}`;
    const { check_runs: runs } = checkPage.parse(await github(path));
    if (runs.some((run) => run.app?.slug === "sonarqubecloud")) return true;
    if (runs.length < 100) return false;
  }
}
async function sonarApp(github: Github, { fork, base }: Target) {
  const repo = `repos/${fork}`;
  const seen = new Set<string>();
  function inspect({ sha }: z.infer<typeof commit>) {
    if (seen.has(sha)) return false;
    seen.add(sha);
    return hasSonarRun(github, repo, sha);
  }
  const path = `${repo}/commits?sha=${encodeURIComponent(base)}&per_page=5`;
  for (const row of z.array(commit).parse(await github(path))) if (await inspect(row)) return true;
  for (let page = 1; ; page++) {
    const data = await github(`${repo}/pulls?state=all&per_page=100&page=${page}`);
    const pulls = z.array(z.object({ head: commit })).parse(data);
    for (const pr of pulls) if (await inspect(pr.head)) return true;
    if (pulls.length < 100) return false;
  }
}

function checkInterpreters(
  target: Target,
  survey: { interpreters?: Interpreters; availableVersions?: string[] },
) {
  const paths = survey.interpreters;
  const available = paths ? Object.keys(paths) : survey.availableVersions;
  // The CLI has checked the range. Cross-check any returned inventory before pinning it.
  if (!available) return;
  const missing = missingPython(target, available);
  requireCheck(!missing.length, `Missing Python interpreter for ${missing.join(", ")}.`);
  if (paths) target[surveyedPython] = paths;
}

export function prerequisites(
  root: string,
  model: string,
  system: { platform?: string; freeBytes?: number; journal?: Journal },
) {
  const token = process.env.GITHUB_TOKEN ?? "";
  const github = (path: string) =>
    requestJson("GitHub", `https://api.github.com/${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  return {
    async token() {
      requireCheck(token, "Set GITHUB_TOKEN.");
      const user = z.object({ login: z.string() }).parse(await github("user"));
      return user.login;
    },
    async rights({ fork }: Target) {
      const repo = z
        .object({
          permissions: z.object({ push: z.boolean(), pull: z.boolean() }),
          archived: z.boolean().optional(),
          allow_squash_merge: z.boolean().optional(),
        })
        .parse(await github(`repos/${fork}`));
      requireCheck(
        repo.permissions.push &&
          repo.permissions.pull &&
          !repo.archived &&
          repo.allow_squash_merge !== false,
        "Need read and push access and squash merges enabled.",
      );
      return fork;
    },
    sonarApp: (t: Target) => sonarApp(github, t),
    async protection({ fork, base }: Target) {
      const path = `repos/${fork}/branches/${encodeURIComponent(base)}/protection`;
      const warning = "Require branches to be up to date and the SonarQube check before merging.";
      try {
        const { required_status_checks: required } = z
          .object({
            required_status_checks: z
              .object({
                strict: z.boolean(),
                contexts: z.array(z.string()).optional(),
                checks: z.array(z.object({ context: z.string() })).optional(),
              })
              .nullish(),
          })
          .parse(await github(path));
        const contexts = [
          ...(required?.contexts ?? []),
          ...(required?.checks ?? []).map((c) => c.context),
        ];
        if (required?.strict && contexts.some((name) => /^Sonar(Qube|Cloud)\b/i.test(name)))
          return "up to date and SonarQube required";
        return { warning };
      } catch {
        return { warning: `Could not verify branch protection. ${warning}` };
      }
    },
    base(t: Target) {
      return githubForge({ ...t, repo: root, token }).headOfBaseBranch();
    },
    async ollama() {
      const url = `${process.env.OLLAMA_HOST || "http://localhost:11434"}/api/chat`;
      const result = await requestJson("Ollama", url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          think: false,
          messages: [{ role: "user", content: "Say OK" }],
          options: { num_predict: 8 },
        }),
      });
      requireCheck(
        z.object({ message: z.object({ content: z.string().trim().min(1) }) }).safeParse(result)
          .success,
        "No reply from the night model.",
      );
      return model;
    },
    async tirion() {
      const version = await command("tirion", ["--version"], root);
      requireCheck(
        version.code === 0 && version.stdout.trim(),
        "Tirion is missing or could not start.",
      );
      return version.stdout.trim();
    },
    disk() {
      const fs = statfsSync(root);
      const bytes = system.freeBytes ?? fs.bavail * fs.bsize;
      requireCheck(bytes >= 1024 ** 3, "Need at least 1 GiB free.");
      return `${Math.floor(bytes / 1024 ** 3)} GiB free`;
    },
    async power() {
      if ((system.platform ?? process.platform) !== "darwin") return "not a Mac";
      const power = await command("pmset", ["-g", "batt"], root);
      requireCheck(
        power.code === 0 && power.stdout.includes("AC Power"),
        "Connect the Mac to mains power.",
      );
      return "AC Power";
    },
    async witness(target: Target, sha: string) {
      const temp = mkdtempSync(join(root, ".doctor-"));
      const repo = join(temp, "repo");
      try {
        await remoteGit(
          temp,
          token,
          "clone",
          "--depth",
          "1",
          "--branch",
          target.base,
          "--",
          `https://github.com/${target.fork}.git`,
          repo,
        );
        const survey = await witnessCli({ ...target, repo }).survey(true);
        requireCheck(
          survey.sha === sha && survey.files.length,
          "Survey did not match the base commit.",
        );
        checkInterpreters(target, survey);
        return `${survey.files.length} files at ${sha}`;
      } finally {
        await removeTemporary(temp, system.journal);
      }
    },
  };
}
export function projectChecks({ project, base }: Target) {
  const get = (path: string, params: Record<string, string>) =>
    requestJson("SonarQube", `https://sonarcloud.io/api/${path}?${new URLSearchParams(params)}`);
  let organization: string | undefined;
  return {
    async project() {
      const data = await get("components/show", { component: project });
      const result = z
        .object({
          component: z.object({ key: z.literal(project), organization: z.string().trim().min(1) }),
        })
        .safeParse(data);
      if (!result.success) throw new Misconfiguration("Project or organization not found.");
      organization = result.data.component.organization;
      return project;
    },
    async profile() {
      if (!organization) throw new Misconfiguration("Missing SonarQube project organization.");
      const data = await get("qualityprofiles/search", { project, organization, language: "py" });
      const profile = z
        .object({
          profiles: z.array(
            z.object({
              language: z.string(),
              name: z.string(),
              activeRuleCount: z.number().optional(),
            }),
          ),
        })
        .parse(data)
        .profiles.find((p) => p.language === "py" && p.activeRuleCount !== 0);
      const required = "Sonar way comprehensive";
      if (profile?.name !== required) {
        const found = profile ? `"${profile.name}"` : "no active Python profile";
        throw new Misconfiguration(`Python type hints require "${required}"; found ${found}.`);
      }
      return profile.name;
    },
    async analysed(sha: string) {
      const data = await get("project_analyses/search", { project, branch: base, ps: "1" });
      const { analyses } = z
        .object({ analyses: z.array(z.object({ revision: z.string().optional() })) })
        .parse(data);
      return analyses[0]?.revision === sha;
    },
  };
}
