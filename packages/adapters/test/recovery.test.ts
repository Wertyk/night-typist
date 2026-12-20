import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import {
  git,
  gitWorkbench,
  parseResult,
  pidFile,
  prepareWitness,
  processInspectionEnv,
  tirionTypist,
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
it("exports an immutable verifier only once; handles a shallow checkout and an invalid export", async () => {
  const dir = temp();
  const project = join(dir, "source");
  mkdirSync(project);
  await git(project, "init", "-b", "main");
  writeFileSync(
    join(project, "pyproject.toml"),
    '[project.scripts]\nwitness = "witness.cli:main"\n',
  );
  await commit(project);
  // Make the test independent of a particular fetch depth and remote branches.
  const command = processAdapter.command;
  const run = vi.spyOn(processAdapter, "command");
  run.mockResolvedValueOnce(failure);
  await expect(prepareWitness(dir, "witness")).rejects.toThrow("history");
  run.mockResolvedValueOnce({ ...failure, code: 0 }).mockResolvedValueOnce(failure);
  await expect(prepareWitness(dir, "witness")).rejects.toThrow("Cannot prepare");
  run.mockImplementationOnce((program, args) => {
    expect(args[2]).toMatch(/^[a-f0-9]{40}:witness$/);
    return command(program, [...args.slice(0, 2), "HEAD"], project);
  });
  const path = await prepareWitness(dir, "witness");
  expect(existsSync(join(path, "pyproject.toml"))).toBe(true);
  expect(await prepareWitness(dir, "witness")).toBe(path);
  expect(run).toHaveBeenCalledTimes(5);
});
it("uses the AST bridge only on the legacy unknown-subcommand error, never on a crashed survey", async () => {
  const dir = temp();
  const cli = witnessCli({ repo: dir, tests: "tests", minPython: "3.7", files: "*.py" });
  const run = vi
    .spyOn(processAdapter, "command")
    .mockResolvedValueOnce({ ...failure, stderr: "invalid choice: 'survey'" })
    .mockResolvedValueOnce({ code: 0, stdout: "commit", stderr: "" })
    .mockResolvedValueOnce({
      code: 0,
      stdout: JSON.stringify({ schema_version: 1, files: [], sha: "commit" }),
      stderr: "",
    });
  expect(await cli.survey()).toEqual({ sha: "commit", files: [] });
  expect(run.mock.calls[2]?.[1]).toContain("-I");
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
