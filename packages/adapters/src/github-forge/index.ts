import { setTimeout as wait } from "node:timers/promises";
import type { Forge, PullRequest } from "@night-typist/application";
import { z } from "zod";
import { Ambiguous, HttpFailure, Misconfiguration, requestJson } from "../failures.ts";
import { gitObjectId, remoteGit } from "../git-workbench/index.ts";

const ref = z.object({ sha: z.string() });
const prSchema = z.object({
  number: z.number(),
  html_url: z.string(),
  title: z.string().optional(),
  body: z.string().nullish(),
  state: z.enum(["open", "closed"]),
  merged: z.boolean().optional(),
  merged_at: z.string().nullish(),
  merge_commit_sha: z.string().nullish(),
  base: ref,
  head: ref,
});
type Settings = {
  repo: string;
  fork: string;
  base: string;
  token: string;
  api?: string;
  sleep?: (ms: number) => Promise<void>;
};
const merged = z.object({ merged: z.literal(true), sha: z.string().min(1) });
function decode<T>(schema: z.ZodType<T>, data: unknown) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new Ambiguous("GitHub: incomplete write response");
  return parsed.data;
}
function validateBranch(name: string) {
  if (!/^nt\/[\w-]+$/.test(name)) throw new Error("Only nt/ branches may be published");
}
export function githubForge({
  fork,
  base,
  token,
  repo,
  api = "https://api.github.com",
  sleep = wait,
}: Settings): Forge {
  const leases = new Map<string, string>();
  function request(path: string, method = "GET", data?: object, allowMissing = false) {
    return requestJson(
      `GitHub ${method} ${path}`,
      `${api}/repos/${fork}/${path}`,
      {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        ...(data ? { body: JSON.stringify(data) } : {}),
      },
      allowMissing,
    );
  }
  async function findBranch(name: string) {
    const data = await request(`git/ref/heads/${name}`, "GET", undefined, true);
    const sha = data === null ? "" : z.object({ object: ref }).parse(data).object.sha;
    leases.set(name, sha);
    return sha ? { name, headSha: sha } : null;
  }
  async function headOfBaseBranch() {
    const branch = await findBranch(base);
    if (!branch) throw new Misconfiguration(`Missing base branch ${base} on ${fork}`);
    return branch.headSha;
  }
  async function pull(data: unknown): Promise<PullRequest> {
    const p = prSchema.parse(data);
    const pr = {
      ...(p.title ? { description: { title: p.title, body: p.body ?? "" } } : {}),
      number: p.number,
      url: p.html_url,
      headSha: p.head.sha,
      baseSha: p.base.sha,
    };
    if (!p.merged && !p.merged_at) return { ...pr, state: p.state };
    if (!p.merge_commit_sha) return { ...pr, state: "merged", mergedBy: "human" };
    const mergeReceipt = p.merge_commit_sha;
    const commit = z
      .object({ commit: z.object({ message: z.string() }) })
      .parse(await request(`commits/${mergeReceipt}`));
    const crew = commit.commit.message.split("\n").includes(`Certificate: ${pr.headSha}`);
    return { ...pr, state: "merged", mergeReceipt, mergedBy: crew ? "crew" : "human" };
  }
  async function byBranch(name: string) {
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
  }
  async function byNumber(expected: PullRequest) {
    const data = prSchema.parse(await request(`pulls/${expected.number}`));
    if (data.number !== expected.number || data.head.sha !== expected.headSha)
      throw new Error("Pull request head changed");
    // A matching merged detail is the receipt for a pending PUT. Attribution
    // via another, potentially lagging, endpoint must not hide that receipt.
    if (data.merged && data.merge_commit_sha)
      return {
        ...expected,
        state: "merged" as const,
        mergedBy: "crew" as const,
        mergeReceipt: data.merge_commit_sha,
      };
    return pull(data);
  }
  // Positive receipts are conclusive. A stale negative is not permission to write again.
  async function settle(pending: string | PullRequest) {
    let found: PullRequest | null = null;
    const states = new Set<string>();
    for (const delay of [0, 5000, 15000]) {
      if (delay) await sleep(delay);
      found = typeof pending === "string" ? await byBranch(pending) : await byNumber(pending);
      if (typeof pending === "string" ? found : found?.state === "merged") return found;
      states.add(found?.state ?? "absent");
    }
    if (states.size !== 1) throw new Ambiguous("GitHub: unstable pull request state");
    return found;
  }
  return {
    findBranch,
    headOfBaseBranch,
    async push(name, headSha) {
      validateBranch(name);
      const expected = leases.get(name);
      if (expected === undefined) throw new Error("No observed lease");
      gitObjectId(headSha);
      leases.delete(name);
      await remoteGit(
        repo,
        token,
        "push",
        `--force-with-lease=refs/heads/${name}:${expected}`,
        "--",
        "origin",
        `${headSha}:refs/heads/${name}`,
      );
      return { name, headSha };
    },
    findPullRequest(name, pending) {
      if (!pending) return byBranch(name);
      return settle(pending === "open" ? name : pending);
    },
    async openPullRequest(name, _baseSha, _headSha, description) {
      validateBranch(name);
      try {
        return pull(
          decode(prSchema, await request("pulls", "POST", { ...description, head: name, base })),
        );
      } catch (error) {
        if (
          !(error instanceof Ambiguous) &&
          !(error instanceof HttpFailure && error.status === 422)
        )
          throw error;
        const existing = await settle(name);
        if (!existing) throw error;
        return existing;
      }
    },
    async updatePullRequest(pr, description) {
      if (pr.description?.title === description.title && pr.description.body === description.body)
        return;
      await request(`pulls/${pr.number}`, "PATCH", description);
    },
    async setPullRequestState(pr, state) {
      return pull(await request(`pulls/${pr.number}`, "PATCH", { state }));
    },
    async merge(pr, headSha, baseSha) {
      const current = await headOfBaseBranch();
      if (current !== baseSha) return { state: "base_moved", baseSha: current };
      try {
        const result = await request(`pulls/${pr.number}/merge`, "PUT", {
          merge_method: "squash",
          sha: headSha,
          commit_message: `Certified annotation-only change.\n\nCertificate: ${headSha}`,
        });
        return decode(merged, result).sha;
      } catch (error) {
        if (error instanceof HttpFailure && [405, 409].includes(error.status))
          return { state: "base_moved", baseSha: await headOfBaseBranch() };
        if (!(error instanceof Ambiguous)) throw error;
        const found = await settle(pr);
        if (found?.state !== "merged" || !found.mergeReceipt) throw error;
        return found.mergeReceipt;
      }
    },
  };
}
