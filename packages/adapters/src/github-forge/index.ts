import type { Forge, PullRequest } from "@night-typist/application";
import { z } from "zod";
import { remoteGit } from "../git-workbench/index.ts";

const ref = z.object({ sha: z.string() });
const prSchema = z.object({
  number: z.number(),
  html_url: z.string(),
  state: z.enum(["open", "closed"]),
  merged_at: z.string().nullish(),
  merge_commit_sha: z.string().nullish(),
  base: ref,
  head: ref,
});
type Settings = { repo: string; fork: string; base: string; token: string; api?: string };
function validateBranch(name: string) {
  if (!/^nt\/[\w-]+$/.test(name)) throw new Error("Only nt/ branches may be published");
}
export function githubForge({
  fork,
  base,
  token,
  repo,
  api = "https://api.github.com",
}: Settings): Forge {
  const leases = new Map<string, string>();
  async function request(path: string, method = "GET", data?: object, allowMissing = false) {
    const response = await fetch(`${api}/repos/${fork}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(data ? { body: JSON.stringify(data) } : {}),
      signal: AbortSignal.timeout(30000),
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub ${method} ${path}: ${response.status}`);
    return response.json();
  }
  async function findBranch(name: string) {
    const data = await request(`git/ref/heads/${name}`, "GET", undefined, true);
    const sha = data === null ? "" : z.object({ object: ref }).parse(data).object.sha;
    leases.set(name, sha);
    return sha ? { name, headSha: sha } : null;
  }
  async function headOfBaseBranch() {
    const branch = await findBranch(base);
    if (!branch) throw new Error("Missing base branch");
    return branch.headSha;
  }
  async function pull(data: unknown): Promise<PullRequest> {
    const p = prSchema.parse(data);
    const pr = { number: p.number, url: p.html_url, headSha: p.head.sha, baseSha: p.base.sha };
    if (!p.merged_at) return { ...pr, state: p.state };
    if (!p.merge_commit_sha) return { ...pr, state: "merged", mergedBy: "human" };
    const mergeReceipt = p.merge_commit_sha;
    const commit = z
      .object({ commit: z.object({ message: z.string() }) })
      .parse(await request(`commits/${mergeReceipt}`));
    const crew = commit.commit.message.split("\n").includes(`Certificate: ${pr.headSha}`);
    return { ...pr, state: "merged", mergeReceipt, mergedBy: crew ? "crew" : "human" };
  }
  return {
    findBranch,
    headOfBaseBranch,
    async push(name, headSha) {
      validateBranch(name);
      const expected = leases.get(name);
      if (expected === undefined) throw new Error("No observed lease");
      leases.delete(name);
      await remoteGit(
        repo,
        token,
        "push",
        `--force-with-lease=refs/heads/${name}:${expected}`,
        "origin",
        `${headSha}:refs/heads/${name}`,
      );
      return { name, headSha };
    },
    async findPullRequest(name) {
      validateBranch(name);
      const query = new URLSearchParams({
        head: `${fork.split("/")[0]}:${name}`,
        base,
        state: "all",
        sort: "created",
        direction: "desc",
      });
      const rows = z.array(prSchema).parse(await request(`pulls?${query}`));
      return rows.length ? pull(rows[0]) : null;
    },
    async openPullRequest(name, baseSha, headSha) {
      validateBranch(name);
      const title = `Add type annotations for ${name.slice(3)}`;
      const body = `Annotation-only change against ${baseSha}. The certificate for the published head (${headSha}) records the scope, program equivalence, tests and runtime evidence.`;
      return pull(await request("pulls", "POST", { title, body, head: name, base }));
    },
    async merge(pr, headSha, baseSha) {
      const current = await headOfBaseBranch();
      if (current !== baseSha) return { state: "base_moved", baseSha: current };
      const result = await request(`pulls/${pr.number}/merge`, "PUT", {
        merge_method: "squash",
        sha: headSha,
        commit_message: `Certified annotation-only change.\n\nCertificate: ${headSha}`,
      });
      return z.object({ merged: z.literal(true), sha: z.string() }).parse(result).sha;
    },
  };
}
