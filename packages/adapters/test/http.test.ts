import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { git, githubForge, sonarGate } from "../src/index.ts";

async function server(handle: (url: URL, method: string, body: string) => unknown) {
  const requests: URL[] = [];
  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    requests.push(url);
    let body = "";
    for await (const chunk of req) body += chunk;
    const result = handle(url, req.method ?? "", body);
    if (result === "disconnect") {
      req.socket.destroy();
      return;
    }
    if (typeof result === "number") res.statusCode = result;
    res.end(JSON.stringify(result));
  });
  await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
  onTestFinished(() => {
    http.close();
  });
  const address = http.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return { url: `http://127.0.0.1:${address.port}`, requests };
}
const head = "a".repeat(40),
  base = "b".repeat(40);
const pr = { number: 1, url: "pr/1", state: "open" as const, headSha: head, baseSha: base };
it("backs off, pins analysis to a commit and reads every issue page for that PR and baseline", async () => {
  let polls = 0;
  const api = await server((url) => {
    if (url.pathname.endsWith("list")) {
      const failures = ["disconnect", 429, { pullRequests: [{ key: "1", commit: { sha: base } }] }];
      return failures[polls++] ?? { pullRequests: [{ key: "1", commit: { sha: head } }] };
    }
    if (url.pathname.endsWith("project_status")) return { projectStatus: { status: "OK" } };
    return {
      paging: { total: 2, pageSize: 1, pageIndex: Number(url.searchParams.get("p")) },
      issues: [{ component: "fork:mod.py", line: 4, rule: "S1", message: "hint" }],
    };
  });
  const pauses: number[] = [];
  const sonar = sonarGate("fork", "main", api.url, async (ms) => {
    pauses.push(ms);
  });
  expect(await sonar.baselineIssues("mod.py")).toHaveLength(2);
  const result = await sonar.gate(pr, head, 90000);
  expect(result.status).toBe("passed");
  expect(result.issues).toHaveLength(2);
  expect(result.issues[0]).toMatchObject({ file: "mod.py", line: 4 });
  expect(pauses).toEqual([5000, 10000, 5000]);
  expect(api.requests[0]?.searchParams.get("branch")).toBe("main");
  expect(api.requests.at(-1)?.pathname).toContain("list");
  for (const url of api.requests.slice(-4, -1))
    expect(url.searchParams.get("pullRequest")).toBe("1");
});
it("never accepts an absent analysis or an HTTP error as evidence", async () => {
  const api = await server((url) => (url.pathname.endsWith("list") ? { pullRequests: [] } : 403));
  const gate = sonarGate("fork", "main", api.url);
  expect((await gate.gate(pr, head, 30)).status).toBe("timeout");
  await expect(gate.baselineIssues("mod.py")).rejects.toThrow("403");
});
it("finds closed and merged PRs, checks base movement and pins the squash head", async () => {
  const bodies: string[] = [];
  let moved = true;
  let merged = false;
  const data = { number: 1, html_url: "pr/1", head: { sha: head }, base: { sha: base } };
  const api = await server((url, method, body) => {
    if (method !== "GET") bodies.push(body);
    if (method === "POST") return { ...data, state: "open" };
    if (method === "PUT") return { merged: true, sha: "receipt" };
    if (url.pathname.endsWith("pulls"))
      return [
        {
          ...data,
          state: "closed",
          merged_at: merged ? "yesterday" : null,
          merge_commit_sha: "receipt",
        },
      ];
    if (url.pathname.endsWith("commits/receipt"))
      return { commit: { message: `Certificate: ${head}` } };
    if (url.pathname.endsWith("main")) return { object: { sha: moved ? head : base } };
    return url.pathname.endsWith("gone") ? 404 : 500;
  });
  const forge = githubForge({
    repo: ".",
    fork: "user/fork",
    base: "main",
    token: "token",
    api: api.url,
  });
  expect((await forge.findPullRequest("nt/a"))?.state).toBe("closed");
  expect(api.requests[0]?.searchParams.get("state")).toBe("all");
  merged = true;
  expect(await forge.findPullRequest("nt/a")).toMatchObject({
    state: "merged",
    mergeReceipt: "receipt",
  });
  expect(await forge.findBranch("nt/gone")).toBeNull();
  await expect(forge.findBranch("nt/error")).rejects.toThrow("500");
  await expect(forge.push("main", head)).rejects.toThrow(/nt\//);
  expect(await forge.openPullRequest("nt/a", base, head)).toEqual(pr);
  expect(await forge.merge(pr, head, base)).toEqual({ state: "base_moved", baseSha: head });
  moved = false;
  expect(await forge.merge(pr, head, base)).toBe("receipt");
  expect(JSON.parse(bodies[1] ?? "{}")).toMatchObject({ sha: head, merge_method: "squash" });
  expect(bodies.join()).not.toContain("token");
});
it("rejects incomplete pages and stale results if analysis changes while reading issues", async () => {
  let polls = 0,
    broken = false;
  const api = await server((url) => {
    if (url.pathname.endsWith("list"))
      return { pullRequests: [{ key: "1", commit: { sha: ++polls === 2 ? base : head } }] };
    if (url.pathname.endsWith("project_status")) return { projectStatus: { status: "ERROR" } };
    return {
      paging: { total: 1 },
      issues: broken ? [] : [{ component: "mod.py", rule: "s", message: "issue" }],
    };
  });
  const gate = sonarGate("project", "main", api.url, async () => {});
  expect(await gate.gate(pr, head, 1000)).toEqual({
    status: "failed",
    issues: [{ file: "mod.py", rule: "s", message: "issue" }],
  });
  expect(polls).toBe(4);
  broken = true;
  await expect(gate.gate(pr, head, 1000)).rejects.toThrow("Incomplete issue page");
  const limited = await server(() => 429);
  expect(await sonarGate("project", "main", limited.url).gate(pr, head, 50)).toEqual({
    status: "timeout",
    issues: [],
  });
});
it("distinguishes no PR, a human merge, and a missing base from a crew receipt", async () => {
  const row = {
    number: 1,
    html_url: "pr/1",
    state: "closed",
    merged_at: "now",
    head: { sha: head },
    base: { sha: base },
  };
  const api = await server((url) => {
    if (url.pathname.endsWith("pulls")) {
      const name = url.searchParams.get("head");
      if (name === "user:nt/missing") return [];
      return [name === "user:nt/merge" ? { ...row, merge_commit_sha: "sha" } : row];
    }
    if (url.pathname.includes("commits")) return { commit: { message: "manually merged" } };
    return 404;
  });
  const forge = githubForge({
    repo: ".",
    fork: "user/fork",
    base: "main",
    token: "token",
    api: api.url,
  });
  expect(await forge.findPullRequest("nt/missing")).toBeNull();
  for (const name of ["nt/merge", "nt/unknown"])
    expect(await forge.findPullRequest(name)).toMatchObject({ state: "merged", mergedBy: "human" });
  await expect(forge.headOfBaseBranch()).rejects.toThrow("Missing base");
  await expect(forge.push("nt/merge", head)).rejects.toThrow("lease");
});
it("uses the observed remote lease, never embeds credentials and refuses a raced update", async () => {
  const repo = mkdtempSync(join(tmpdir(), "lease-"));
  onTestFinished(() => rmSync(repo, { recursive: true, force: true }));
  await git(repo, "init", "-b", "main");
  await git(repo, "init", "--bare", "remote");
  await git(repo, "remote", "add", "origin", join(repo, "remote"));
  const commit = async () => {
    await git(
      repo,
      "-c",
      "user.name=test",
      "-c",
      "user.email=x@y",
      "commit",
      "--allow-empty",
      "-m",
      "test",
    );
    return git(repo, "rev-parse", "HEAD");
  };
  const sha = await commit();
  const api = await server(() => 404);
  const forge = githubForge({
    repo,
    fork: "user/fork",
    base: "main",
    token: "not-in-remote",
    api: api.url,
  });
  const branch = "nt/mod";
  await forge.findBranch(branch);
  expect(await forge.push(branch, sha)).toEqual({ name: branch, headSha: sha });
  await forge.findBranch(branch);
  await expect(forge.push(branch, await commit())).rejects.toThrow();
  expect(await git(repo, "remote", "-v")).not.toContain("not-in-remote");
});
