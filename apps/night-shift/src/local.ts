import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  Ambiguous,
  git,
  type gitWorkbench,
  pidFile,
  readJson,
  readRecording,
  removeTemporary,
  stopTypist,
  sweepTemporary,
  writeJson,
} from "@night-typist/adapters";
import {
  type CodeTypist,
  type Forge,
  type Journal,
  type PullRequest,
  type QualityGate,
  type Surveyor,
  tokenSpend,
  type WitnessBench,
  type Worktree,
} from "@night-typist/application";
import type { Certificate } from "@night-typist/domain";

type Answer = {
  name: string;
  edits: string[];
  verdicts: Certificate["verdict"][];
  issues?: string[];
  blind?: number;
  reason?: string;
  unavailable?: boolean;
  error?: string;
};
type Effects = {
  pending?: { name: string; headSha: string };
  pushes: string[];
  opens: string[];
  closes?: string[];
  reopens?: string[];
  polls?: string[];
  merges: string[];
  runs: string[];
  prs: Record<string, PullRequest>;
};
export const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const fileOf = (a: Answer) => `examples/${a.name}.py`;
function source(a: Answer, hint?: string) {
  const header = hint ? "from __future__ import annotations\n\n" : "";
  const args = hint ? `x: int) -> ${hint}` : "x)";
  return `${header}def ${a.name}(${args}:\n    return x\n`;
}
export async function prepareLocal(
  state: string,
  base: string,
  recordings = resolve(import.meta.dirname, "../../../shifts/recorded.json"),
  journal?: Journal,
) {
  const remote = join(state, "remote.git"),
    file = join(state, "answers.json");
  if (!existsSync(file)) writeJson(file, readJson(recordings));
  const recording = Array.isArray(readJson(file)) ? null : readRecording(file);
  await sweepTemporary(state, /^(?:remote\.tmp|seed|seed-[a-zA-Z0-9]{6})$/, journal);
  if (existsSync(remote)) return { remote, recording };
  const scratch = mkdtempSync(join(state, "seed-"));
  const staging = join(scratch, "remote.git");
  try {
    if (recording) {
      const bundle = resolve(dirname(recordings), "base.bundle");
      await git(state, "clone", "--bare", "--branch", base, "--", bundle, staging);
      await git(staging, "config", "core.logAllRefUpdates", "true");
    } else await seedLocal(join(scratch, "seed"), file, base, staging);
    renameSync(staging, remote);
    return { remote, recording };
  } finally {
    await removeTemporary(scratch, journal);
  }
}
async function seedLocal(temp: string, file: string, base: string, staging: string) {
  mkdirSync(join(temp, "examples"), { recursive: true });
  for (const a of readJson<Answer[]>(file)) {
    if (!/^\w+$/.test(a.name)) throw new Error("Invalid recording");
    writeFileSync(join(temp, fileOf(a)), source(a));
  }
  await git(temp, "init", "-b", base);
  await git(temp, "add", ".");
  await git(
    temp,
    "-c",
    "user.name=Night Typist",
    "-c",
    "user.email=local@localhost",
    "commit",
    "-m",
    "Unannotated examples",
  );
  await git(temp, "clone", "--bare", temp, staging);
}

// A detached writer models the CLI surviving its supervisor. Its only argument
// is the tree, so the exact same PID check is exercised on the next launch.
async function orphan(state: string, tree: Worktree) {
  const child = spawn(
    process.execPath,
    [
      "-e",
      `const fs=require('node:fs');const file=process.argv[1]+'/writing';
 setInterval(()=>fs.appendFileSync(file,'.'),20);setTimeout(()=>process.exit(),30000);`,
      tree.path,
    ],
    { env: { PATH: process.env.PATH }, detached: true, stdio: "ignore" },
  );
  child.unref();
  writeFileSync(pidFile(state, tree), String(child.pid));
  writeJson(join(state, "orphan.json"), { pid: child.pid, path: tree.path });
  while (!existsSync(join(tree.path, "writing"))) {
    if (child.exitCode !== null) throw new Error("Writer failed");
    await wait(10);
  }
}
type LocalForgeOptions = {
  repo: string;
  remote: string;
  base: string;
  effects: Effects;
  save: () => void;
  inject: (p: string) => void;
  squash: boolean;
  armed: (p: string) => boolean;
  exposed: (() => Promise<void>) | undefined;
};
function localForge({
  repo,
  remote,
  base,
  effects,
  save,
  inject,
  squash,
  armed,
  exposed,
}: LocalForgeOptions): Forge {
  const headOfBaseBranch = () => git(remote, "rev-parse", `refs/heads/${base}`);
  const leases = new Map<string, string>();
  // A push changes a bare ref and the file service cannot commit its count
  // atomically with Git. Resolve an outstanding write from the ref itself.
  function pushed(name: string, headSha: string) {
    const pr = effects.prs[name];
    if (pr) effects.prs[name] = { ...pr, headSha };
    effects.pushes.push(name);
    delete effects.pending;
    save();
  }
  async function findBranch(name: string) {
    const sha = await git(remote, "for-each-ref", "--format=%(objectname)", `refs/heads/${name}`);
    if (effects.pending?.name === name && effects.pending.headSha === sha) pushed(name, sha);
    leases.set(name, sha);
    return sha ? { headSha: sha, name } : null;
  }
  function merged(name: string, pr: PullRequest, mergeReceipt: string): PullRequest {
    const value = {
      ...pr,
      state: "merged" as const,
      mergeReceipt,
      mergedBy: "crew" as const,
    };
    effects.prs[name] = value;
    effects.merges.push(name);
    save();
    return value;
  }
  return {
    headOfBaseBranch,
    findBranch,
    async push(name, headSha) {
      effects.pending = { name, headSha };
      save();
      await git(
        repo,
        "push",
        `--force-with-lease=refs/heads/${name}:${leases.get(name)}`,
        "origin",
        `${headSha}:refs/heads/${name}`,
      );
      inject("push:during");
      if (effects.prs[name]) await exposed?.();
      pushed(name, headSha);
      inject("publish:during");
      return { name, headSha };
    },
    async findPullRequest(name) {
      const pr = effects.prs[name];
      if (pr?.state !== "open") return pr ?? null;
      const branch = await findBranch(name);
      if (!branch) throw new Error("Missing branch");
      const updated = { ...pr, headSha: branch.headSha };
      // The base can advance again before the PR log catches up with update-ref.
      const format = squash ? "%H %(trailers:key=Source-Head,valueonly,separator=)" : "%H %H";
      const history = await git(
        remote,
        "log",
        "--first-parent",
        `--format=${format}`,
        `${pr.baseSha}..refs/heads/${base}`,
      );
      const receipt = history
        .split("\n")
        .find((line) => line.endsWith(` ${branch.headSha}`))
        ?.split(" ")[0];
      return receipt ? merged(name, updated, receipt) : updated;
    },
    async openPullRequest(name, baseSha, headSha) {
      const number = effects.opens.push(name);
      const pr = { number, url: `local:pull/${number}`, state: "open" as const, baseSha, headSha };
      effects.prs[name] = pr;
      save();
      inject("open_pr:during");
      await exposed?.();
      return pr;
    },
    setPullRequestState(pr, state) {
      const name = effects.opens[pr.number - 1];
      if (!name) throw new Error("Unknown PR");
      const updated = { ...pr, state };
      effects.prs[name] = updated;
      const key = state === "closed" ? "closes" : "reopens";
      effects[key] ??= [];
      effects[key].push(name);
      save();
      inject(state === "closed" ? "close_pr:during" : "reopen_pr:during");
      return Promise.resolve(updated);
    },
    async merge(pr, headSha, baseSha) {
      const name = effects.opens[pr.number - 1];
      if (!name) throw new Error("Unknown PR");
      let commit = headSha;
      if (squash) {
        const tree = await git(remote, "rev-parse", `${headSha}^{tree}`);
        const message = await git(remote, "log", "-1", "--format=%B", headSha);
        commit = await git(
          remote,
          "-c",
          "user.name=Night Typist",
          "-c",
          "user.email=",
          "commit-tree",
          tree,
          "-p",
          baseSha,
          "-m",
          `${message}\nSource-Head: ${headSha}`,
        );
      }
      await git(remote, "update-ref", `refs/heads/${base}`, commit, baseSha);
      inject("base:during");
      await exposed?.();
      merged(name, pr, commit);
      inject("merge:during");
      if (armed("ambiguous:during")) throw new Ambiguous("Lost merge reply");
      return commit;
    },
  };
}

export function localServices(
  state: string,
  base: string,
  bench: Awaited<ReturnType<typeof gitWorkbench>>,
  inject: (point: string) => void,
  armed: (point: string) => boolean,
  squash: boolean,
  exposed?: () => Promise<void>,
) {
  const remote = join(state, "remote.git"),
    log = join(state, "effects.json");
  const answers = () => readJson<Answer[]>(join(state, "answers.json"));
  const effects: Effects = existsSync(log)
    ? readJson(log)
    : { pushes: [], opens: [], merges: [], runs: [], prs: {} };
  const save = () => writeJson(log, effects);
  const runs = () => bench.entries();
  function answer(file: string) {
    const a = answers().find((row) => fileOf(row) === file);
    if (!a) throw new Error("Recording missing");
    return a;
  }
  function run(tree: Worktree) {
    const r = runs().find((r) => r.worktree.path === tree.path);
    if (!r) throw new Error("Missing worktree");
    return r;
  }
  const surveyor: Surveyor = {
    async survey() {
      return {
        sha: await git(bench.repo, "rev-parse", "HEAD"),
        files: answers().map((a) => ({
          path: fileOf(a),
          readsAnnotations: false,
          contentHash: hash(source(a)),
          functions: [
            {
              qualname: a.name,
              complexity: 1,
              annotated: readFileSync(join(bench.repo, fileOf(a)), "utf8").includes("x: int"),
              line: 1,
            },
          ],
        })),
      };
    },
  };
  const typist: CodeTypist = {
    stop: (tree) => stopTypist(state, tree),
    async run(brief, tree) {
      if (armed("typist:during")) {
        await orphan(state, tree);
        inject("typist:during");
      }
      const { attempt, batch } = run(tree);
      const a = answer(batch.file);
      if (a.error) throw new Error(a.error);
      const key = `${batch.batchId}:${attempt}`;
      const pause = a.unavailable && attempt === 1 && !effects.runs.includes(key);
      effects.runs.push(key);
      save();
      if (pause)
        return {
          kind: "unavailable",
          ...tokenSpend({ input: 1, cached: 0, output: 0 }),
          retryAfterMs: 1,
        };
      writeFileSync(join(state, `${batch.batchId}-${attempt}.txt`), brief);
      writeFileSync(join(tree.path, batch.file), source(a, a.edits[attempt - 1]));
      return {
        kind: "incomplete",
        message: "recorded",
        ...tokenSpend({ input: 12, cached: 4, output: 2 }),
      };
    },
  };
  const witness: WitnessBench = {
    async certify(tree, file, headSha) {
      const { attempt, baseSha } = run(tree);
      const a = answer(file);
      const verdict = a.verdicts[attempt - 1];
      if (!verdict) throw new Error("Missing recorded verdict");
      return {
        schemaVersion: 1,
        baseSha,
        headSha,
        file,
        minPython: "3.7",
        verdict,
        astSha256: hash(source(a)),
        fileSha256: hash(source(a, a.edits[attempt - 1])),
        anyCount: 0,
        newPlaces: [`${a.name}.x`, `${a.name}.return`],
        newAnyPlaces: [],
        tools: { recorded: "1" },
        reasons: a.reason
          ? [{ code: "recorded", message: a.reason, function: a.name, line: 3 }]
          : [],
        functions: [{ qualname: a.name, line: 3, annotated: true, witnessed: true }],
        checks: [
          "scope",
          "syntax",
          "same_program",
          "comments",
          "tests",
          "mypy",
          "runtime_evidence",
        ].map((name) => ({
          name,
          status: verdict !== "certified" && name === "runtime_evidence" ? "failed" : "passed",
        })),
      };
    },
  };
  const qualityGate: QualityGate = {
    async baselineIssues() {
      return [];
    },
    async gate(pr) {
      const name = effects.opens[pr.number - 1];
      const a = answers().find((row) => name?.startsWith(`nt/${row.name}-`));
      if (!name || !a) throw new Error("No recorded gate");
      if (a.blind) {
        effects.polls ??= [];
        effects.polls.push(name);
        save();
        if (effects.polls.filter((n) => n === name).length <= a.blind)
          return { status: "blind", issues: [] };
      }
      const message = a.issues?.[effects.pushes.filter((b) => b === name).length - 1];
      return {
        status: "passed",
        issues: message ? [{ message, rule: "S1", file: fileOf(a) }] : [],
      };
    },
  };
  return {
    surveyor,
    typist,
    witness,
    qualityGate,
    forge: localForge({
      repo: bench.repo,
      remote,
      base,
      effects,
      save,
      inject,
      squash,
      armed,
      exposed,
    }),
  };
}
