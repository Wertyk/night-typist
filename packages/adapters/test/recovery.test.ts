import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import {
  git,
  gitWorkbench,
  Misconfiguration,
  Outage,
  parseResult,
  pidFile,
  processInspectionEnv,
  tirionTypist,
  Unexpected,
  witnessCli,
} from "../src/index.ts";
import * as processAdapter from "../src/process.ts";

function temp() {
  const state = mkdtempSync(join(tmpdir(), "recovery-"));
  onTestFinished(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(state, { recursive: true, force: true });
  });
  return state;
}
async function commit(dir: string) {
  await git(dir, "add", ".");
  await git(dir, "-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "-m", "test");
  return git(dir, "rev-parse", "HEAD");
}
const failure = { code: 2, stdout: "", stderr: "missing" };
it("distinguishes git network failures, auth and stale leases; missing Tirion cannot be retried", async () => {
  const dir = temp();
  const run = vi.spyOn(processAdapter, "command");
  for (const op of ["clone", "fetch", "push"]) {
    for (const stderr of [
      "Could not resolve host: example",
      "Failed to connect",
      "The requested URL returned error: 502",
      "HTTP 429",
      "Operation timed out",
      "RPC failed; curl 56 Connection reset by peer",
    ]) {
      run.mockResolvedValueOnce({ ...failure, stderr });
      await expect(git(dir, op)).rejects.toBeInstanceOf(Outage);
    }
  }
  run
    .mockResolvedValueOnce({ ...failure, stderr: "Authentication failed" })
    .mockResolvedValueOnce({ ...failure, stderr: "stale info" });
  await expect(git(dir, "fetch")).rejects.toBeInstanceOf(Misconfiguration);
  await expect(git(dir, "push")).rejects.toBeInstanceOf(Unexpected);
  expect(() => parseResult(127, "", "tirion: not found")).toThrow(Misconfiguration);
  expect(() => parseResult(1, '{"error":"HTTP 401 Unauthorized"}', "")).toThrow(Misconfiguration);
  for (const stderr of [
    "HTTP 502 Bad Gateway",
    "connection lost",
    "ECONNREFUSED",
    "getaddrinfo ENOTFOUND",
  ])
    expect(() => parseResult(1, "", stderr)).toThrow(Outage);
});
it("runs only the installed survey command even if the subcommand is missing", async () => {
  const dir = temp();
  const cli = witnessCli({ repo: dir, tests: "tests", minPython: "3.7", files: "*.py" });
  const run = vi
    .spyOn(processAdapter, "command")
    .mockResolvedValueOnce({ ...failure, stderr: "invalid choice: 'survey'" })
    .mockResolvedValue(failure);
  await expect(cli.survey()).rejects.toThrow("witness_error");
  expect(run).toHaveBeenCalledTimes(2);
  for (const [command, args] of run.mock.calls) {
    expect(command).toBe("uv");
    expect(args).toContain("survey");
  }
  run.mockClear().mockResolvedValue(failure);
  await expect(cli.survey()).rejects.toThrow("witness_error");
  expect(run).toHaveBeenCalledTimes(2);
});
it("fetches a moved base, and recovers a partial checkout or a drain before commit", async () => {
  const state = temp();
  const origin = join(state, "source");
  mkdirSync(origin);
  await git(origin, "init", "-b", "main");
  writeFileSync(join(origin, "x"), "base");
  await commit(origin);
  const bench = await gitWorkbench(state, origin, "main", "x@users.noreply.github.com");
  writeFileSync(join(origin, "x"), "moved");
  const base = await commit(origin);
  const batch = { batchId: "sample-abcd1234", file: "x", functions: [] };
  const unclaimed = await bench.create(base, batch, 1);
  await bench.cleanup(unclaimed);
  expect(await bench.refresh()).toBe(base);
  expect(await git(bench.repo, "rev-parse", "HEAD")).toBe(base);
  const first = await bench.create(base, batch, 1);
  expect(await git(first.path, "rev-parse", "HEAD")).toBe(base);
  await bench.restore();
  await bench.suspend();
  expect(bench.entries()).toHaveLength(0);
  const next = await bench.create(base, batch, 1);
  expect(next.path).not.toBe(first.path);
  rmSync(next.path, { recursive: true });
  expect(await bench.findAttempt({ ...batch, attempt: 1 })).toEqual({
    worktree: next,
    commit: null,
  });
  await bench.suspend();
  expect(bench.entries()).toHaveLength(0);
  await bench.cleanupAll();
});
it("fails closed for malformed PIDs and tolerates a process exiting between inspection and SIGTERM", async () => {
  const state = temp();
  const tree = { path: join(state, "ours") };
  const file = pidFile(state, tree);
  const stop = tirionTypist(state).stop;
  vi.stubEnv("TIRION_PS_SOCKET", undefined);
  expect(processInspectionEnv()).toEqual({});
  const inspect = vi
    .spyOn(processAdapter, "command")
    .mockResolvedValue({ code: 0, stdout: tree.path, stderr: "" });
  const kill = vi.spyOn(process, "kill").mockImplementation(() => {
    throw Object.assign(new Error("gone"), { code: "ESRCH" });
  });
  for (const value of ["malformed", "1", String(process.pid)]) {
    writeFileSync(file, value);
    await stop(tree);
  }
  expect(inspect).not.toHaveBeenCalled();
  writeFileSync(file, "23567");
  await stop(tree);
  expect(kill).toHaveBeenCalledWith(23567, "SIGTERM");
  expect(parseResult(0, "{}", "").kind).toBe("incomplete");
});
