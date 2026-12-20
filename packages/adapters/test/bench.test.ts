import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import {
  fileJournal,
  git,
  gitWorkbench,
  parseResult,
  pidFile,
  prepareWitness,
  sqliteState,
  stopTypist,
  tirionTypist,
  witnessCli,
} from "../src/index.ts";

function temp() {
  const dir = mkdtempSync(join(tmpdir(), "bench-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const batch = {
  batchId: "sample-abcd1234",
  file: "sample.py",
  functions: [{ qualname: "C.f", complexity: 4, line: 5, annotated: false }],
};
const email = "crew@users.noreply.github.com";
async function repo() {
  const state = temp();
  const remote = join(state, "origin");
  mkdirSync(remote);
  await git(remote, "init", "-b", "main");
  writeFileSync(join(remote, batch.file), "def f(): pass\n");
  await git(remote, "add", ".");
  await git(remote, "-c", "user.name=test", "-c", `user.email=${email}`, "commit", "-m", "base");
  const base = await git(remote, "rev-parse", "HEAD");
  const bench = await gitWorkbench(state, remote, "main", email);
  const tree = await bench.create(base, batch, 1);
  return { base, bench, state, tree };
}
it("recovers a detached commit containing even unrelated edits and its exact token count", async () => {
  const { base, bench, tree } = await repo();
  expect(await bench.findAttempt({ batchId: batch.batchId, attempt: 1 })).toEqual({
    worktree: tree,
    commit: null,
  });
  expect((await bench.commit(tree, batch.file, 2)).changed).toBe(false);
  writeFileSync(join(tree.path, "other"), "unrelated");
  const commit = await bench.commit(tree, batch.file, 17);
  expect(commit.changed).toBe(true);
  expect(await bench.findAttempt({ batchId: batch.batchId, attempt: 1 })).toEqual({
    worktree: tree,
    commit,
  });
  const log = await git(tree.path, "log", "-1", "--format=%an %ae %B");
  for (const field of ["Night Typist", email, "C.f", `Batch: ${batch.batchId}`, "Attempt: 1"])
    expect(log).toContain(field);
  expect(log).not.toMatch(/Tirion|Omega|Witness/);
  expect(await bench.diff(base, commit.headSha)).toContain("unrelated");
  await bench.cleanup(tree);
  await bench.cleanup(tree);
  expect(existsSync(tree.path)).toBe(false);
});
it("rolls back a partial plan, persists receipts and cuts only a torn last line", async () => {
  const dir = temp();
  const db = sqliteState(dir);
  const plan = { id: "s", startedAt: "now", planned: 1, parked: 0 };
  const stored = {
    ...batch,
    state: "planned" as const,
    attempts: [],
    note: null,
    decision: null,
    pullRequest: null,
  };
  await expect(db.save(stored)).rejects.toThrow("Unknown batch");
  expect(await db.load(stored.batchId)).toBeNull();
  await expect(db.savePlan(plan, [stored, stored])).rejects.toThrow();
  expect(await db.loadPlan("s")).toBeNull();
  await db.savePlan(plan, [stored]);
  await db.recordIntent("a");
  expect(await db.lookup("a")).toMatchObject({ receipt: null });
  await db.recordOutcome("a", { number: 42 });
  db.close();
  const again = sqliteState(dir);
  await again.recordIntent("a");
  expect(await again.lookup("a")).toMatchObject({ receipt: { number: 42 } });
  expect(await again.list()).toEqual([stored]);
  again.close();
  const log = fileJournal(dir);
  await log.append({
    type: "batch",
    batch: batch.batchId,
    attempt: 1,
    step: "typist",
    outcome: "done",
    evidence: { detail: "5 functions, 22 s" },
  });
  expect(readFileSync(join(dir, "night-shift.log"), "utf8")).toMatch(
    /\d\d:\d\d:\d\d typist +sample-abcd1234 +attempt 1.*5 functions, 22 s/,
  );
});
it("uses a configured verifier and rejects a missing project before starting a live run", async () => {
  const dir = temp();
  const project = join(dir, "verifier");
  mkdirSync(project);
  await expect(prepareWitness(dir, project)).rejects.toThrow(/Witness/);
  writeFileSync(
    join(project, "pyproject.toml"),
    '[project.scripts]\nwitness = "witness.cli:main"\n',
  );
  expect(await prepareWitness(dir, project)).toBe(project);
});
it("never kills an unrelated PID and escalates for a matching process ignoring TERM", async () => {
  const dir = temp();
  const tree = { path: join(dir, "old-tree") };
  const child = spawn(
    process.execPath,
    [
      "-e",
      "process.on('SIGTERM',()=>{}); console.log('ready');setTimeout(()=>{},10000)",
      tree.path,
    ],
    { env: { PATH: process.env.PATH } },
  );
  onTestFinished(() => {
    if (child.exitCode === null && !child.signalCode) child.kill();
  });
  await once(child.stdout, "data");
  const other = { path: join(dir, "different") };
  writeFileSync(pidFile(dir, other), String(child.pid));
  await stopTypist(dir, other);
  expect(child.signalCode).toBeNull();
  const exited = once(child, "exit");
  writeFileSync(pidFile(dir, tree), String(child.pid));
  await stopTypist(dir, tree);
  expect(await exited).toEqual([null, "SIGKILL"]);
}, 15000);
it("handles status, limits, usage and malformed replies without exposing model text", () => {
  expect(
    parseResult(1, '{"error":"usage_limit","retry_after_ms":4200,"cost":{"total_tokens":3}}', ""),
  ).toEqual({ kind: "unavailable", retryAfterMs: 4200, tokensUsed: 3 });
  expect(
    parseResult(
      1,
      '{"outcome":{"status":"incomplete"},"incomplete":{"reason":"step_limit"},"final_text":"do not log"}',
      "",
    ),
  ).toEqual({ kind: "incomplete", message: "step_limit", tokensUsed: 0 });
  expect(parseResult(75, "", "offline").kind).toBe("unavailable");
  expect(parseResult(1, '{"error":"usage limit reached"}', "").kind).toBe("unavailable");
  expect(parseResult(1, "not json", "").kind).toBe("incomplete");
  expect(
    parseResult(
      0,
      '{"outcome":{"status":"completed"},"usage":{"input_tokens":7,"output_tokens":2}}',
      "",
    ),
  ).toMatchObject({ kind: "complete", tokensUsed: 9 });
});
it("supervises the real wrapper; neither child gets git credentials in argv or environment", async () => {
  const { state, tree, base } = await repo();
  const token = "private-github-value";
  vi.stubEnv("GITHUB_TOKEN", token);
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const trace = join(state, "trace");
  const fake = (program: string, output: string, status: number) =>
    writeFileSync(
      join(state, program),
      `#!/bin/sh\n(env; echo "$@") >> '${trace}'\ncat <<'EOF'\n${output}\nEOF\nexit ${status}\n`,
      { mode: 0o755 },
    );
  fake("tirion", '{"outcome":{"status":"incomplete","reason":"budget"}}', 1);
  const typist = tirionTypist(state);
  expect(await typist.run("do work", tree)).toMatchObject({ kind: "incomplete" });
  const cli = witnessCli({ repo: tree.path, files: "*.py", tests: "tests", minPython: "3.7" });
  fake(
    "uv",
    JSON.stringify({
      schema_version: 1,
      sha: base,
      files: [
        {
          path: "sample.py",
          content_hash: "hash",
          reads_annotations: false,
          functions: batch.functions,
        },
      ],
    }),
    0,
  );
  expect(await cli.survey()).toMatchObject({
    sha: base,
    files: [{ contentHash: "hash", readsAnnotations: false }],
  });
  await git(
    tree.path,
    "-c",
    "user.name=test",
    "-c",
    `user.email=${email}`,
    "commit",
    "--allow-empty",
    "-m",
    "head",
  );
  const head = await git(tree.path, "rev-parse", "HEAD");
  for (const [code, verdict] of [
    [0, "certified"],
    [1, "rejected"],
    [3, "needs_human"],
  ] as const) {
    fake(
      "uv",
      JSON.stringify({
        schema_version: 1,
        head_sha: head,
        base_sha: base,
        file: batch.file,
        verdict,
        ast_sha256: "a",
        file_sha256: "b",
        min_python: "3.7",
        any_count: 0,
        tools: {},
        checks: [],
        functions: [],
        reasons: [],
      }),
      code,
    );
    expect(await cli.certify(tree, batch.file, head)).toMatchObject({
      headSha: head,
      baseSha: base,
      verdict,
    });
  }
  fake("uv", "failed", 2);
  await expect(cli.certify(tree, batch.file, head)).rejects.toThrow("witness_error");
  fake("uv", "invalid", 1);
  await expect(cli.survey()).rejects.toThrow("witness_error");
  const log = readFileSync(trace, "utf8");
  expect(log).not.toContain(token);
  expect(log).not.toContain("GITHUB_TOKEN");
  expect(log.match(/witness certify/g)).toHaveLength(5);
  for (const text of [
    "--cd",
    tree.path,
    "--in-process",
    "--prompt -",
    "--format result-json",
    "fail-on-ask",
    "--no-subagents",
    "--no-memory-auto-save",
    "--max-model-requests",
    "--timeout",
    "TIRION_SETTINGS_PATH=",
  ])
    expect(log).toContain(text);
}, 15000);
