import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import {
  fileJournal,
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
it("distinguishes a missing tool from a refused link target or directory", async () => {
  const dir = realpathSync(temp());
  const bin = join(dir, "bin"),
    cellar = join(dir, "cellar"),
    target = join(cellar, "git"),
    link = join(bin, "git");
  mkdirSync(bin);
  mkdirSync(cellar);
  // A PATH entry that isn't a directory doesn't count as finding git.
  vi.stubEnv("PATH", `${import.meta.filename}:${bin}`);
  const resolve = () => processAdapter.executable("git");
  expect(resolve).toThrow("git not found on PATH");
  symlinkSync(target, link);
  expect(resolve).toThrow(`${link} is a dangling link`);
  writeFileSync(target, "#!/bin/sh\necho installed");
  expect(resolve).toThrow(`${target} is not executable`);
  chmodSync(target, 0o775);
  chmodSync(cellar, 0o777);
  const result = await processAdapter.command("git", ["--version"], dir);
  expect(result.stderr).toBe(`${cellar} is writable by everybody`);
  chmodSync(cellar, 0o775);
  chmodSync(bin, 0o777);
  expect(resolve).toThrow(`${bin} is writable by everybody`);
  chmodSync(bin, 0o775);
  expect(resolve()).toBe(target);
});

it("pins the executable behind a package manager link and skips unsafe or unusable tools", async () => {
  const dir = temp();
  const bin = join(dir, "bin"),
    shared = join(dir, "shared"),
    broken = join(dir, "broken");
  for (const path of [bin, shared, broken]) mkdirSync(path);
  chmodSync(bin, 0o775);
  chmodSync(shared, 0o777);
  vi.stubEnv("PATH", `${shared}:${broken}:${bin}`);
  writeFileSync(join(shared, "git"), "#!/bin/sh\necho unsafe", { mode: 0o755 });
  writeFileSync(join(broken, "git"), "not executable");
  await expect(git(dir, "--version")).rejects.toThrow();
  symlinkSync("missing", join(broken, "uv"));
  const tool = join(dir, "uv"),
    link = join(bin, "uv");
  writeFileSync(tool, "#!/bin/sh\necho installed", { mode: 0o755 });
  symlinkSync(tool, link);
  const run = () => processAdapter.command("uv", ["--version"], dir);
  expect((await run()).stdout.trim()).toBe("installed");
  rmSync(link);
  expect((await run()).stdout.trim()).toBe("installed");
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
it("waits for Git and uv locks without deleting them or spending the verifier's evidence retry", async () => {
  const state = temp();
  const lock = join(state, "index.lock");
  writeFileSync(lock, "owned");
  const run = vi.spyOn(processAdapter, "command");
  const success = { code: 0, stderr: "", stdout: "ready" };
  run
    .mockResolvedValueOnce({
      ...failure,
      stderr: `fatal: Unable to create '${lock}': File exists.`,
    })
    .mockResolvedValueOnce(success);
  expect(await git(state, "add", "-A")).toBe("ready");
  run
    .mockResolvedValueOnce({ ...failure, stderr: "error: Failed to acquire lock at .venv/.lock" })
    .mockResolvedValueOnce({
      ...failure,
      stderr: "error: Failed to remove temporary directory: Directory not empty (os error 66)",
    })
    .mockResolvedValueOnce(failure)
    .mockResolvedValueOnce({
      ...success,
      stdout: JSON.stringify({ schema_version: 1, sha: "base", files: [] }),
    });
  expect(
    await witnessCli({ repo: state, tests: "tests", minPython: "3.7", files: "*.py" }).survey(),
  ).toEqual({ sha: "base", files: [] });
  expect(run.mock.calls.at(-1)?.[1]).toContain("--frozen");
  expect(readFileSync(lock, "utf8")).toBe("owned");
});
it("classifies a missing object after a successful fetch and defers a busy worktree", async () => {
  const state = temp(),
    origin = join(state, "source");
  mkdirSync(origin);
  await git(origin, "init", "-b", "main");
  writeFileSync(join(origin, "x"), "base");
  const base = await commit(origin);
  const journal = fileJournal(join(state, "out"));
  const bench = await gitWorkbench(state, origin, "main", "x@y", "", journal);
  expect(await bench.mergeTree(base, "f".repeat(40))).toBeNull();
  const batch = { batchId: "sample-abcd1234", file: "x", functions: [] };
  const tree = await bench.create(base, batch, 1);
  const run = processAdapter.command;
  const busy = vi
    .spyOn(processAdapter, "command")
    .mockImplementation(async (...args) =>
      args[1][1] === "remove" ? { ...failure, stderr: "Directory not empty" } : run(...args),
    );
  await bench.cleanup(tree);
  expect(await journal.list()).toMatchObject([{ step: "cleanup", outcome: "deferred" }]);
  expect(await bench.findAttempt({ ...batch, attempt: 1 })).toBeNull();
  busy.mockRestore();
  await gitWorkbench(state, origin, "main", "x@y", "", journal);
  expect(existsSync(tree.path)).toBe(false);
}, 10000);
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
