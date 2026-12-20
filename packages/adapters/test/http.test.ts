import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { git, githubForge, Misconfiguration, Outage, sonarGate, Unexpected } from "../src/index.ts";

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
    if (result instanceof Response)
      res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(result instanceof Response ? await result.text() : JSON.stringify(result));
  });
  await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
  onTestFinished(() => {
    http.close();
  });
  const address = http.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return { url: `http://127.0.0.1:${address.port}`, requests };
}
it("classifies connection, status and rate-limit failures without leaking credentials", async () => {
  const responses = [
    "disconnect",
    502,
    429,
    new Response(null, { status: 403, headers: { "Retry-After": "25" } }),
    new Response(null, {
      status: 403,
      headers: {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": String(Math.ceil(Date.now() / 1000) + 30),
      },
    }),
    401,
    403,
    422,
    404,
  ];
  const api = await server(() => responses.shift());
  const forge = githubForge({
    repo: ".",
    fork: "user/fork",
    base: "main",
    token: "token",
    api: api.url,
  });
  for (let i = 0; i < 3; i++) await expect(forge.headOfBaseBranch()).rejects.toBeInstanceOf(Outage);
  await expect(forge.headOfBaseBranch()).rejects.toMatchObject({ retryAfterMs: 25000 });
  await expect(forge.headOfBaseBranch()).rejects.toMatchObject({
    retryAfterMs: expect.any(Number),
  });
  for (let i = 0; i < 2; i++)
    await expect(forge.headOfBaseBranch()).rejects.toBeInstanceOf(Misconfiguration);
  await expect(forge.headOfBaseBranch()).rejects.toBeInstanceOf(Unexpected);
  await expect(sonarGate("missing", "main", api.url).baselineIssues("a.py")).rejects.toBeInstanceOf(
    Misconfiguration,
  );
});
it("does not treat a forbidden response with unused quota as a rate limit", async () => {
  const responses = [
    new Response(null, {
      status: 403,
      headers: { "x-ratelimit-remaining": "42", "x-ratelimit-reset": "1234" },
    }),
    new Response(null, { status: 403, headers: { "x-ratelimit-reset": "1234" } }),
    new Response(null, {
      status: 429,
      headers: { "retry-after": new Date(Date.now() + 30000).toUTCString() },
    }),
    503,
    undefined,
  ];
  const api = await server(() => responses.shift());
  const sonar = sonarGate("p", "base", api.url, undefined, true);
  await expect(sonar.baselineIssues("file")).rejects.toBeInstanceOf(Misconfiguration);
  await expect(sonar.baselineIssues("file")).rejects.toMatchObject({ retryAfterMs: 0 });
  await expect(sonar.baselineIssues("file")).rejects.toMatchObject({
    retryAfterMs: expect.any(Number),
  });
  await expect(sonar.gate(pr, head, 90000)).rejects.toBeInstanceOf(Outage);
  await expect(sonar.baselineIssues("file")).rejects.toBeInstanceOf(Unexpected);
});
it("reports a lost git server as an outage during clone, fetch and push", async () => {
  const repo = mkdtempSync(join(tmpdir(), "offline-"));
  onTestFinished(() => rmSync(repo, { recursive: true, force: true }));
  const api = await server(() => 502);
  await git(repo, "init", "-b", "main");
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
  for (const args of [
    ["clone", api.url, "target"],
    ["fetch", api.url],
    ["push", api.url, "main"],
  ])
    await expect(git(repo, ...args)).rejects.toBeInstanceOf(Outage);
  expect(api.requests.length).toBeGreaterThanOrEqual(3);
});
function analysis(sha: string, qualityGateStatus = "OK", analysisDate = "today") {
  return { key: "1", commit: { sha }, status: { qualityGateStatus }, analysisDate };
}
it.each(["aba", "old", "flip", "date", "missing status"])(
  "binds the gate and all issue pages to the same listed analysis: %s",
  async (scenario) => {
    let lists = 0;
    let pages = 0;
    const api = await server((url) => {
      if (url.pathname.endsWith("list")) {
        lists++;
        let row: unknown = analysis(head, "ERROR");
        if ((scenario === "old" && lists === 1) || (scenario === "flip" && lists === 2))
          row = analysis(base);
        if (scenario === "date" && lists === 1) row = analysis(head, "ERROR", "yesterday");
        if (scenario === "missing status" && lists === 1) row = { key: "1", commit: { sha: head } };
        return { pullRequests: [row] };
      }
      if (url.pathname.endsWith("project_status"))
        return {
          projectStatus: { status: "OK", conditions: [{ metricKey: "stale", status: "ERROR" }] },
        };
      return {
        paging: { total: 1 },
        issues: [{ component: "mod", rule: "s", message: `page ${++pages}` }],
      };
    });
    const gate = await sonarGate("fork", "main", api.url, async () => {}).gate(pr, head, 1000);
    expect(gate.status).toBe("failed");
    expect(JSON.stringify(gate)).not.toContain("stale");
    const restart = ["date", "flip"].includes(scenario);
    expect(gate.issues[0]?.message).toBe(restart ? "page 2" : "page 1");
    const initial = scenario === "aba" ? 2 : 3;
    expect(lists).toBe(restart ? 4 : initial);
  },
);
it("uses agreeing conditions only for feedback", async () => {
  const api = await server((url) => {
    if (url.pathname.endsWith("list")) return { pullRequests: [analysis(head, "ERROR")] };
    if (url.pathname.endsWith("project_status"))
      return {
        projectStatus: {
          status: "ERROR",
          conditions: [
            { metricKey: "new_coverage", status: "ERROR", actualValue: "50", errorThreshold: "80" },
          ],
        },
      };
    return { paging: { total: 0 }, issues: [] };
  });
  expect(await sonarGate("fork", "main", api.url).gate(pr, head, 1000)).toMatchObject({
    status: "failed",
    issues: [],
    feedback: [expect.stringContaining("new_coverage")],
  });
});
it("retries a temporary gateway failure at every gate endpoint", async () => {
  const seen = new Set<string>();
  const api = await server((url) => {
    if (!seen.has(url.pathname)) {
      seen.add(url.pathname);
      return 503;
    }
    if (url.pathname.endsWith("list")) return { pullRequests: [analysis(head)] };
    if (url.pathname.endsWith("project_status")) return { projectStatus: { status: "OK" } };
    return { paging: { total: 0 }, issues: [] };
  });
  const pauses: number[] = [];
  expect(
    (
      await sonarGate("fork", "main", api.url, async (ms) => {
        pauses.push(ms);
      }).gate(pr, head, 90000)
    ).status,
  ).toBe("passed");
  expect(pauses).toEqual([5000, 5000, 5000]);
});
const head = "a".repeat(40),
  base = "b".repeat(40);
const pr = { number: 1, url: "pr/1", state: "open" as const, headSha: head, baseSha: base };
it("backs off, pins analysis to a commit and reads every issue page for that PR and baseline", async () => {
  let polls = 0;
  const api = await server((url) => {
    if (url.pathname.endsWith("list")) {
      const failures = ["disconnect", 429, { pullRequests: [{ key: "1", commit: { sha: base } }] }];
      return failures[polls++] ?? { pullRequests: [analysis(head)] };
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
it.each([
  { pulls: [], status: "blind" },
  { pulls: [{ key: "2", commit: { sha: head } }], status: "blind" },
  { pulls: [{ key: "1", commit: { sha: base } }], status: "timeout" },
  { pulls: [{ key: "1", commit: null }], status: "timeout" },
  { pulls: [{ key: "1", commit: { sha: head } }], status: "timeout" },
])("distinguishes a $status gate for $pulls from an HTTP error", async ({ pulls, status }) => {
  const api = await server((url) =>
    url.pathname.endsWith("list") ? { pullRequests: pulls } : 403,
  );
  const gate = sonarGate("fork", "main", api.url);
  expect(await gate.gate(pr, head, 150)).toEqual({ status, issues: [] });
  await expect(gate.baselineIssues("mod.py")).rejects.toThrow("403");
});
const row = {
  number: 1,
  html_url: pr.url,
  head: { sha: head },
  base: { sha: base },
  state: "open",
};
const description = { title: "Hints", body: "Checks" };
function remote(api: string, pauses: number[]) {
  return githubForge({
    repo: ".",
    fork: "user/fork",
    base: "main",
    token: "",
    api,
    sleep: async (ms: number) => {
      pauses.push(ms);
    },
  });
}
it.each(["delayedPR", "replyPR", "422", "disconnect", "invalid shape"])(
  "reconciles an open before another POST: %s",
  async (scenario) => {
    let created = false,
      reads = 0;
    const api = await server((_, method) => {
      if (method === "POST") {
        created = true;
        if (scenario === "disconnect") return scenario;
        if (scenario === "invalid shape") return {};
        if (scenario === "422") return 422;
        return scenario === "replyPR" ? new Response('{"number":') : 502;
      }
      reads++;
      return created && (scenario !== "delayedPR" || reads >= 3) ? [row] : [];
    });
    const pauses: number[] = [];
    expect(await remote(api.url, pauses).openPullRequest("nt/a", base, head, description)).toEqual(
      pr,
    );
    expect(api.requests.filter((url) => !url.search)).toHaveLength(1);
    if (scenario === "delayedPR") expect(pauses).toEqual([5000, 15000]);
  },
);
it("a stable negative takes at least three reads over twenty seconds, even after restart", async () => {
  const pauses: number[] = [];
  const api = await server((_, method) => (method === "POST" ? 502 : []));
  const forge = remote(api.url, pauses);
  await expect(forge.openPullRequest("nt/a", base, head, description)).rejects.toMatchObject({
    name: "Ambiguous",
  });
  expect(api.requests).toHaveLength(4);
  expect(pauses).toEqual([5000, 15000]);
  expect(await forge.findPullRequest("nt/a", "open")).toBeNull();
  expect(pauses).toEqual([5000, 15000, 5000, 15000]);
});
it.each(["late502", "badreply", "disconnect", "invalid shape"])(
  "reads the merged PR with our head after a lost PUT: %s",
  async (scenario) => {
    let reads = 0,
      puts = 0;
    const api = await server((url, method) => {
      if (method === "PUT") {
        puts++;
        if (scenario === "disconnect") return scenario;
        if (scenario === "invalid shape") return { merged: true };
        return scenario === "late502" ? 502 : new Response('{"merged":true,');
      }
      if (url.pathname.endsWith("/pulls/1"))
        return ++reads < 3
          ? row
          : { ...row, state: "closed", merged: true, merge_commit_sha: "receipt" };
      if (url.pathname.endsWith("/commits/receipt"))
        return { commit: { message: `Certificate: ${head}` } };
      return { object: { sha: base } };
    });
    const pauses: number[] = [];
    expect(await remote(api.url, pauses).merge(pr, head, base)).toBe("receipt");
    expect(puts).toBe(1);
    expect(pauses).toEqual([5000, 15000]);
  },
);
it("does not accept a lost PUT for another head, or reuse a nonexistent PR on 422", async () => {
  const api = await server((url, method) => {
    if (method === "PUT") return 502;
    if (method === "POST") return 422;
    if (url.pathname.endsWith("/pulls/1"))
      return {
        ...row,
        head: { sha: base },
        state: "closed",
        merged: true,
        merge_commit_sha: "receipt",
      };
    if (url.pathname.endsWith("/pulls")) return [];
    return { object: { sha: base } };
  });
  const forge = remote(api.url, []);
  await expect(forge.merge(pr, head, base)).rejects.toThrow("head changed");
  await expect(forge.openPullRequest("nt/a", base, head, description)).rejects.toThrow("422");
});
it("a changing negative is not a stable answer to a pending merge", async () => {
  let calls = 0;
  const api = await server(() => ({ ...row, state: ++calls === 2 ? "closed" : "open" }));
  await expect(remote(api.url, []).findPullRequest("nt/a", pr)).rejects.toMatchObject({
    name: "Ambiguous",
  });
});
it("uses the matching merged detail even if the attribution endpoint is down", async () => {
  const api = await server((url, method) => {
    if (method === "PUT") return 502;
    if (url.pathname.endsWith("/pulls/1"))
      return { ...row, state: "closed", merged: true, merge_commit_sha: "receipt" };
    if (url.pathname.endsWith("/commits/receipt")) return 503;
    return { object: { sha: base } };
  });
  expect(await remote(api.url, []).merge(pr, head, base)).toBe("receipt");
});
it("unavailable condition text does not replace a listed verdict", async () => {
  const api = await server((url) => {
    if (url.pathname.endsWith("list")) return { pullRequests: [analysis(head, "ERROR")] };
    if (url.pathname.endsWith("project_status")) return 404;
    return { paging: { total: 0 }, issues: [] };
  });
  expect(await sonarGate("fork", "main", api.url).gate(pr, head, 1000)).toEqual({
    status: "failed",
    issues: [],
  });
});
it.each([405, 409])("interprets branch protection HTTP %i as a raced base", async (status) => {
  let moved = false;
  const api = await server((_, method) => {
    if (method === "PUT") {
      moved = true;
      return status;
    }
    return { object: { sha: moved ? head : base } };
  });
  expect(await remote(api.url, []).merge(pr, head, base)).toEqual({
    state: "base_moved",
    baseSha: head,
  });
});
it("requests redelivery by changing only the state of the same GitHub pull request", async () => {
  const calls: unknown[] = [];
  const api = await server((url, method, body) => {
    const data = JSON.parse(body);
    calls.push([method, url.pathname, data]);
    return { number: 1, html_url: pr.url, head: { sha: head }, base: { sha: base }, ...data };
  });
  const forge = githubForge({
    repo: ".",
    fork: "user/fork",
    base: "main",
    token: "token",
    api: api.url,
  });
  const closed = await forge.setPullRequestState(pr, "closed");
  expect(closed).toEqual({ ...pr, state: "closed" });
  expect(await forge.setPullRequestState(closed, "open")).toEqual(pr);
  expect(calls).toEqual([
    ["PATCH", "/repos/user/fork/pulls/1", { state: "closed" }],
    ["PATCH", "/repos/user/fork/pulls/1", { state: "open" }],
  ]);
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
  expect(
    await forge.openPullRequest("nt/a", base, head, {
      title: "Add type hints to a.py: f",
      body: "Checks passed",
    }),
  ).toEqual(pr);
  expect(await forge.merge(pr, head, base)).toEqual({ state: "base_moved", baseSha: head });
  moved = false;
  expect(await forge.merge(pr, head, base)).toBe("receipt");
  expect(JSON.parse(bodies[1] ?? "{}")).toMatchObject({ sha: head, merge_method: "squash" });
  expect(bodies.join()).not.toContain("token");
});
it("updates the description of a reused pull request only if the submitted certificate changed it", async () => {
  let saved = { title: "previous", body: "old" };
  let writes = 0;
  const api = await server((_, method, body) => {
    if (method === "PATCH") {
      writes++;
      saved = JSON.parse(body);
    }
    return [
      {
        ...saved,
        number: 1,
        html_url: "pr/1",
        head: { sha: head },
        base: { sha: base },
        state: "open",
      },
    ];
  });
  const forge = githubForge({
    repo: ".",
    fork: "user/fork",
    base: "main",
    token: "token",
    api: api.url,
  });
  const description = { title: "Add type hints to x.py: f", body: "new evidence" };
  for (let i = 0; i < 2; i++)
    await forge.updatePullRequest?.((await forge.findPullRequest("nt/a")) ?? pr, description);
  expect(writes).toBe(1);
  expect(saved).toEqual(description);
});
it("rejects incomplete pages and stale results if analysis changes while reading issues", async () => {
  let polls = 0,
    broken = false;
  const api = await server((url) => {
    if (url.pathname.endsWith("list"))
      return { pullRequests: [analysis(++polls === 2 ? base : head, "ERROR")] };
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
  await expect(forge.push(branch, "--help")).rejects.toThrow(/object id/i);
  await forge.findBranch(branch);
  expect(await forge.push(branch, sha)).toEqual({ name: branch, headSha: sha });
  await forge.findBranch(branch);
  await expect(forge.push(branch, await commit())).rejects.toThrow();
  expect(await git(repo, "remote", "-v")).not.toContain("not-in-remote");
});
