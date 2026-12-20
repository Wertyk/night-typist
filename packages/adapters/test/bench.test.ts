import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { expect, it, onTestFinished, vi } from "vitest";
import {
  checkWitness,
  fileJournal,
  git,
  gitWorkbench,
  parseResult,
  pidFile,
  prerequisites,
  readShift,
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
  const usage = { input: 20, cached: 9, output: 6 };
  const commit = await bench.commit(tree, batch.file, 17, undefined, usage);
  expect(commit).toMatchObject({ changed: true, tokensUsed: 17, usage });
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
  expect(() => checkWitness(project)).toThrow(/Witness/);
  writeFileSync(
    join(project, "pyproject.toml"),
    '[project.scripts]\nwitness = "witness.cli:main"\n',
  );
  expect(checkWitness(project)).toBe(project);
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
it("stops the writer in the Typist's group even when the leader exits on TERM", async () => {
  const state = temp();
  const tree = { path: join(state, "owned-tree") };
  mkdirSync(tree.path);
  const file = join(tree.path, "writing");
  const child = spawn(
    process.execPath,
    [
      "-e",
      `
    const writer=require('node:child_process').spawn(process.execPath,['-e',
      "process.on('SIGTERM',()=>{});setInterval(()=>require('node:fs').appendFileSync(process.argv[1],'.'),15);setTimeout(()=>process.exit(),6000);console.log('ready')", process.argv[1]+'/writing'], {stdio:'inherit'});
    `,
      tree.path,
    ],
    { detached: true, env: { PATH: process.env.PATH } },
  );
  await once(child.stdout, "data");
  await vi.waitFor(() => expect(existsSync(file)).toBe(true));
  writeFileSync(pidFile(state, tree), String(child.pid));
  await stopTypist(state, tree);
  const before = readFileSync(file, "utf8");
  await wait(120);
  expect(readFileSync(file, "utf8")).toBe(before);
}, 10000);
it("reaps a writing child after a successful Tirion exit and removes its home", async () => {
  const { state, tree } = await repo();
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const trace = join(state, "heartbeat");
  writeFileSync(
    join(state, "tirion"),
    `#!/bin/sh
"${process.execPath}" -e 'const fs=require("node:fs"), home=process.env.HOME;
setInterval(()=>{fs.mkdirSync(home,{recursive:true});fs.appendFileSync(home+"/busy",".");fs.appendFileSync(process.argv[1],".")},10);
setTimeout(()=>process.exit(),5000)' '${trace}' </dev/null >/dev/null 2>&1 &
while [ ! -s '${trace}' ]; do sleep 0.02; done
echo '{"outcome":{"status":"completed"}}'`,
    { mode: 0o755 },
  );
  expect(await tirionTypist(state).run("type", tree)).toMatchObject({ kind: "complete" });
  const before = readFileSync(trace, "utf8");
  await wait(120);
  expect(readFileSync(trace, "utf8")).toBe(before);
  expect((await fs.readdir(state)).some((n) => n.startsWith("home-"))).toBe(false);
}, 10000);
it("retries a busy home, then journals deferred cleanup without losing the completed result", async () => {
  const { state, tree } = await repo();
  const journal = fileJournal(join(state, "out"));
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  writeFileSync(
    join(state, "tirion"),
    `#!/bin/sh\necho '{"outcome":{"status":"completed"},"usage":{"total_tokens":42}}'`,
    { mode: 0o755 },
  );
  const remove = fs.rm;
  let tries = 0;
  vi.spyOn(fs, "rm").mockImplementation(async (path, options) => {
    if (String(path).startsWith(join(state, "home-"))) {
      tries++;
      throw Object.assign(new Error("still writing"), { code: "ENOTEMPTY" });
    }
    return remove(path, options);
  });
  expect(await tirionTypist(state, undefined, journal).run("type", tree)).toMatchObject({
    kind: "complete",
    tokensUsed: 42,
  });
  expect(tries).toBeGreaterThan(1);
  expect(await journal.list()).toMatchObject([
    {
      step: "cleanup",
      outcome: "deferred",
      evidence: { detail: expect.stringMatching(/home-.*ENOTEMPTY/) },
    },
  ]);
}, 10000);
it("charges only uncached input and output from Tirion's recorded turn, never the session", () => {
  // run1.json from night-typist-spike, stripped of text, identifiers and request details.
  const recording = readFileSync(join(import.meta.dirname, "tirion-run1.json"), "utf8");
  const spend = { tokensUsed: 26552, usage: { input: 150464, cached: 131434, output: 7522 } };
  expect(parseResult(0, recording, "")).toMatchObject({ kind: "complete", ...spend });
  const result = JSON.parse(recording);
  result.usage.session.input_tokens += 500;
  expect(parseResult(75, JSON.stringify(result), "")).toMatchObject({
    kind: "unavailable",
    ...spend,
  });
  result.usage.turn.cached_input_tokens = null;
  expect(parseResult(1, JSON.stringify(result), "")).toMatchObject({
    kind: "incomplete",
    tokensUsed: 157986,
    usage: { input: 150464, cached: 0, output: 7522 },
  });
});
it("keeps the complete omission reason for the ledger, not the rest of the model reply", () => {
  const reason = `${"The caller expects an index. ".repeat(12)}Changing that would change the code.`;
  const reply = {
    outcome: { status: "completed" },
    final_text: `OMITTED C.f: ${reason}\nNot evidence\nANY C.f.x: ${reason}\nANY C.f.return:   `,
  };
  expect(parseResult(0, JSON.stringify(reply), "")).toMatchObject({
    omissions: { "C.f": reason },
    anyReasons: { "C.f.x": reason },
  });
});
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
it("closes local IPC and the network but still allows the worktree checker", () => {
  const config = readFileSync(resolve("config/typist.toml"), "utf8");
  const section = (name: string) => config.split(`[${name}]`)[1]?.split(/^\[/m)[0];
  expect(section("permissions.shell_sandbox")).toMatch(/^local_ipc\s*=\s*"closed"$/m);
  expect(section("access_profiles.typist")).toMatch(/^network\s*=\s*"deny"$/m);
  expect(section("permissions")).toContain("Bash(./.typist/check *)");
});
it("isolates the Typist, blocks questions and previews by absolute path without staging the checker", async () => {
  const { state, tree, base } = await repo();
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const bin = join(state, ".venv/bin");
  mkdirSync(bin, { recursive: true });
  const executable = (path: string, body: string) =>
    writeFileSync(path, `#!/bin/sh\n${body}`, { mode: 0o755 });
  executable(join(bin, "witness"), 'echo "CERTIFIED $*"');
  executable(
    join(state, "tirion"),
    `test "$HOME" = "$TIRION_HOME" && test -z "$(ls -A "$HOME")" || exit 5
 while [ "$1" != --hooks-config ]; do shift; done
 cp "$2" '${state}/hooks.json'
 echo '{"outcome":{"status":"completed"},"final_text":"OMITTED C.f: cannot change its default"}'`,
  );
  const result = await tirionTypist(state, {
    witnessProject: state,
    tests: ["pkg/tests", "it's a path"],
    minPython: "3.10",
    pythonPath: ["src"],
  }).run("work", tree);
  expect(result).toMatchObject({
    kind: "complete",
    omissions: { "C.f": "cannot change its default" },
  });
  const hook = JSON.parse(readFileSync(join(state, "hooks.json"), "utf8")).hooks
    .PermissionRequest[0];
  expect(hook.matcher).toBe("*");
  expect(hook.hooks[0].onFailure).toBe("block");
  const denied = spawnSync("/bin/sh", ["-c", hook.hooks[0].command], { encoding: "utf8", env: {} });
  expect(denied.status).toBe(2);
  expect(denied.stderr).toContain("Not allowed");
  const check = () =>
    spawnSync("./.typist/check", [batch.file], {
      cwd: tree.path,
      encoding: "utf8",
      env: { PATH: process.env.PATH },
    });
  expect(check().stdout).toContain("CERTIFIED preview");
  for (const term of [
    `--tests ${tree.path}/pkg/tests --tests ${tree.path}/it's a path`,
    `--python-path ${tree.path}/src`,
    "--min-python 3.10",
    `--file ${tree.path}/sample.py`,
  ])
    expect(check().stdout).toContain(term);
  expect(await git(tree.path, "status", "--porcelain")).toBe("");
  executable(
    join(bin, "witness"),
    `if [ "$1" = preview ]; then exit 2; fi
     printf '%s\\n' "$PWD" "$@" > '${state}/fallback-args'
     echo '{"verdict":"needs_human","reasons":[{"code":"test","message":"ambiguous"}]}';exit 3`,
  );
  writeFileSync(
    join(tree.path, batch.file),
    "from __future__ import annotations\ndef f() -> None: pass\n",
  );
  expect(check().stdout).toContain("NEEDS HUMAN");
  const [clone, ...args] = readFileSync(join(state, "fallback-args"), "utf8").split("\n");
  expect(clone).not.toBe(tree.path);
  for (const name of [batch.file, "pkg/tests", "it's a path", "src"]) {
    expect(args).toContain(`${clone}/${name}`);
  }
  expect(await git(tree.path, "rev-parse", "HEAD")).toBe(base);
}, 15000);
it.each([
  ["bad", 0, "second"],
  ["bad", 1, "second"],
  ["third", 0, "third"],
  ["bad", 75, "second"],
  ["bad", 124, "second"],
  ["second", 0, "second"],
] as const)(
  "uses the last certified file after %s with exit %i",
  async (last, status, expected) => {
    const { state, tree } = await repo();
    vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    const bin = join(state, ".venv/bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "witness"),
      `#!/bin/sh\n[ "$2" = --help ] && exit 0\nif grep -q bad sample.py; then echo REJECTED; exit 1; fi\necho CERTIFIED\n`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(state, "tirion"),
      `#!/bin/sh
for version in first second bad; do
  echo "$version" > sample.py
  ./.typist/check sample.py >/dev/null
done
echo ${last} > sample.py
if [ ${status} = 124 ]; then echo 'timed out' >&2; fi
echo '{"outcome":{"status":"completed"},"usage":{"total_tokens":10},"final_text":"ANY f.return: Varies by provider"}'
exit ${status}\n`,
      { mode: 0o755 },
    );
    const result = await tirionTypist(state, {
      witnessProject: state,
      minPython: "3.11",
      tests: ["tests"],
      pythonPath: [],
    }).run("work", tree, batch.file);
    expect(result.kind).not.toBe("unavailable");
    expect(result.tokensUsed).toBe(10);
    expect(result).toMatchObject({ anyReasons: { "f.return": "Varies by provider" } });
    expect(readFileSync(join(tree.path, batch.file), "utf8").trim()).toBe(expected);
    expect(await git(tree.path, "status", "--porcelain")).toBe(" M sample.py");
  },
);
function boltons() {
  const target = readShift(resolve("shifts/boltons.json")).targets[0];
  if (!target || "error" in target) throw new Error("invalid boltons config");
  return target;
}

it("pins only the four published stub sets and refuses unverified or unsafe requirements", () => {
  const targets = readShift(resolve("shifts/night-1.json")).targets;
  expect(targets.flatMap((t) => ("stubs" in t && t.stubs ? [t.stubs.package] : []))).toEqual([
    "types-cachetools",
    "types-jmespath",
    "sortedcontainers-stubs",
    "types-boltons",
  ]);
  const path = join(temp(), "config.json");
  for (const invalid of [
    { sha256: [] },
    { sha256: ["abc"] },
    { package: "-e ." },
    { version: "1 --pre" },
  ]) {
    const t = boltons();
    writeFileSync(path, JSON.stringify({ targets: [{ ...t, stubs: { ...t.stubs, ...invalid } }] }));
    expect(readShift(path).targets[0]).toHaveProperty("error");
  }
});
it("reserves explicit static-only coverage for boltons and rejects invalid versions", () => {
  const targets = readShift(resolve("shifts/night-1.json")).targets;
  expect(targets.filter((t) => "staticOnlyPython" in t && t.staticOnlyPython?.length)).toEqual([
    boltons(),
  ]);
  expect(boltons().staticOnlyPython).toEqual(["3.7"]);
  const path = join(temp(), "config.json");
  for (const version of ["3.10", "3.15", "typo"]) {
    writeFileSync(
      path,
      JSON.stringify({
        targets: [{ ...boltons(), minPython: "3.11", staticOnlyPython: [version] }],
      }),
    );
    expect(readShift(path).targets[0]).toHaveProperty("error");
  }
});

it("doctor refuses a gap, then pins the same preflight paths for the room and a resumed crew", async () => {
  const { state, tree, base } = await repo();
  const target = {
    ...boltons(),
    minPython: "3.11",
    staticOnlyPython: ["3.11", "3.12"],
    witnessProject: state,
  };
  const paths = { "3.13": `${state}/python 3.13`, "3.14": `${state}/it's python` };
  const stub = (path: string, body: string) =>
    writeFileSync(path, `#!/bin/sh\n${body}`, { mode: 0o755 });
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const realGit = spawnSync("which", ["git"], { encoding: "utf8" }).stdout.trim();
  stub(join(state, "git"), `case "$*" in *clone*) exit 0;; esac\nexec '${realGit}' "$@"`);
  const survey = (interpreters: Record<string, string>) => {
    const data = {
      schema_version: 1,
      sha: base,
      available_versions: Object.keys(interpreters),
      interpreters,
      files: [{ path: batch.file, content_hash: "x", reads_annotations: false, functions: [] }],
    };
    stub(
      join(state, "uv"),
      `echo "$*" > '${state}/preflight'\ncat <<'EOF'\n${JSON.stringify(data)}\nEOF`,
    );
  };
  const check = () => prerequisites(state, "model", {}).witness(target, base);
  stub(
    join(state, "uv"),
    `echo 'witness failed: missing Python interpreter for 3.13, 3.14' >&2\nexit 2`,
  );
  await expect(check()).rejects.toThrow(/3\.13, 3\.14/);
  stub(
    join(state, "uv"),
    `echo 'witness failed: stub package types-boltons is installed in the Witness environment' >&2\nexit 2`,
  );
  await expect(check()).rejects.toThrow(/types-boltons is installed/);
  survey({ "3.14": paths["3.14"] });
  await expect(check()).rejects.toThrow(/3\.13/);
  survey(paths);
  const identity = JSON.stringify(target);
  await expect(check()).resolves.toContain(base);
  expect(JSON.stringify(target)).toBe(identity);
  expect(readFileSync(join(state, "preflight"), "utf8")).toContain("--forbid-stubs types-boltons");
  expect(readFileSync(join(state, "preflight"), "utf8")).toContain(
    "--min-python 3.11 --static-only 3.11 --static-only 3.12",
  );
  const bin = join(state, ".venv/bin");
  mkdirSync(bin, { recursive: true });
  stub(join(bin, "witness"), `printf '%s\\n' "$@"`);
  const { room } = await import("../src/tirion-typist/room.ts");
  const { home } = await room(state, tree.path, target);
  const result = spawnSync("./.typist/check", [batch.file], {
    cwd: tree.path,
    encoding: "utf8",
    env: { HOME: home, PATH: "/usr/bin:/bin" },
  });
  expect(result.status).toBe(0);
  const trace = join(state, "trace");
  stub(join(state, "uv"), `printf '%s\\n' "$@" > '${trace}'\nexit 2`);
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
  const cli = witnessCli({ ...target, repo: tree.path });
  await expect(
    cli.certify(tree, batch.file, await git(tree.path, "rev-parse", "HEAD")),
  ).rejects.toThrow("witness_error");
  for (const args of [result.stdout, readFileSync(trace, "utf8")]) {
    expect(args).toContain("--static-only\n3.11\n--static-only\n3.12\n");
    for (const [v, path] of Object.entries(paths))
      expect(args).toContain(`--interpreter\n${v}=${path}\n`);
  }
});

it("keeps option-like file, test and source names out of the option parser", async () => {
  const { state, tree, bench, base } = await repo();
  const file = "--help.py";
  writeFileSync(join(tree.path, file), "def f(): pass\n");
  const { headSha } = await bench.commit(tree, file, 1);
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const trace = join(state, "trace");
  const inventory = { schema_version: 1, sha: headSha, files: [], interpreters: {} };
  writeFileSync(
    join(state, "uv"),
    `#!/bin/sh
printf '%s\\n' "$@" >> '${trace}'
case "$*" in *"witness survey"*) echo '${JSON.stringify(inventory)}'; exit 0;; esac
exit 2`,
    { mode: 0o755 },
  );
  const cli = witnessCli({
    repo: tree.path,
    files: "-*.py",
    tests: "--collect-only",
    pythonPath: ["-src"],
    minPython: "3.14",
  });
  await expect(cli.certify(tree, file, headSha)).rejects.toThrow("witness_error");
  const argv = readFileSync(trace, "utf8").split("\n");
  expect(argv).toContain("--files=-*.py");
  for (const name of [file, "--collect-only", "-src"]) {
    expect(argv).not.toContain(name);
    expect(argv).toContain(join(tree.path, name));
  }
  expect(argv.indexOf("--")).toBeGreaterThan(0);
  expect(argv.indexOf("--")).toBeLessThan(argv.indexOf("witness"));
  const { room } = await import("../src/tirion-typist/room.ts");
  const bin = join(state, ".venv/bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "witness"), `#!/bin/sh\nprintf '%s\\n' "$@"`, { mode: 0o755 });
  await room(
    state,
    tree.path,
    { witnessProject: state, tests: ["--collect-only"], pythonPath: ["-src"], minPython: "3.14" },
    file,
  );
  const check = spawnSync("./.typist/check", [file], { cwd: tree.path, encoding: "utf8" });
  expect(check.status).toBe(0);
  for (const name of [file, "--collect-only", "-src"])
    expect(check.stdout.split("\n")).toContain(join(tree.path, name));
  await expect(cli.certify(tree, "../escape.py", headSha)).rejects.toThrow(/checkout/);
  await fs.symlink(state, join(tree.path, "outside"));
  await expect(cli.certify(tree, "outside/trace", headSha)).rejects.toThrow(/checkout/);
  await expect(cli.certify(tree, file, "--help")).rejects.toThrow(/object id/i);
  await expect(bench.diff("--help", base)).rejects.toThrow(/object id/i);
  await expect(bench.create("--help", batch, 2)).rejects.toThrow(/object id/i);
});

it("pins interpreters when recovery certifies a moved-base merge before doctor", async () => {
  const { state, bench, tree, base } = await repo();
  writeFileSync(join(tree.path, "other"), "parallel change");
  const parent = (await bench.commit(tree, batch.file, 0)).headSha;
  writeFileSync(join(tree.path, batch.file), "def f() -> None: pass\n");
  const merge = (await bench.commit(tree, batch.file, 0)).headSha;
  const compared = await bench.mergeTree(base, merge);
  if (!compared || compared.same) throw new Error("Expected a moved base");
  const paths = { "3.14": join(state, "python 3.14") };
  const survey = { schema_version: 1, sha: merge, interpreters: paths, files: [] };
  const trace = join(state, "trace");
  vi.stubEnv("PATH", `${state}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  writeFileSync(
    join(state, "uv"),
    `#!/bin/sh
case "$*" in *"witness survey"*) echo '${JSON.stringify(survey)}'; exit 0;; esac
printf '%s\\n' "$@" > '${trace}'
exit 2`,
    { mode: 0o755 },
  );
  const cli = witnessCli({
    repo: bench.repo,
    files: "*.py",
    tests: "tests",
    minPython: "3.13",
    staticOnlyPython: ["3.13"],
  });
  await expect(cli.certify(compared.worktree, batch.file, merge)).rejects.toThrow("witness_error");
  const args = readFileSync(trace, "utf8");
  expect(args).toContain(`--base\n${parent}\n--head\n${merge}\n`);
  expect(args).toContain(`--static-only\n3.13\n--interpreter\n3.14=${paths["3.14"]}\n`);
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
  const cli = witnessCli({
    repo: tree.path,
    files: ["*.py", "more/*.py"],
    tests: ["tests", "other"],
    pythonPath: ["src", "more"],
    minPython: "3.7",
    staticOnlyPython: ["3.7", "3.8"],
  });
  fake(
    "uv",
    JSON.stringify({
      schema_version: 1,
      sha: base,
      available_versions: ["3.13", "3.14"],
      interpreters: { "3.13": "/some path/python", "3.14": "/another/python" },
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
    availableVersions: ["3.13", "3.14"],
    interpreters: { "3.13": "/some path/python", "3.14": "/another/python" },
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
        ...(code === 3
          ? { imported_versions: ["3.14"], static_only_versions: ["3.7", "3.8"] }
          : {}),
        any_count: 1,
        ...(code === 0
          ? { new_places: ["C.f.x", "C.f.return"], new_any_places: ["C.f.return"] }
          : {}),
        tools: {},
        checks: [],
        functions: [
          {
            ...batch.functions[0],
            witnessed: true,
            ...(code === 0 ? { any_places: ["return"] } : {}),
          },
        ],
        reasons: [],
      }),
      code,
    );
    expect(await cli.certify(tree, batch.file, head)).toMatchObject({
      headSha: head,
      baseSha: base,
      ...(code === 3 ? { importedVersions: ["3.14"], staticOnlyVersions: ["3.7", "3.8"] } : {}),
      ...(code === 0
        ? {
            newPlaces: ["C.f.x", "C.f.return"],
            newAnyPlaces: ["C.f.return"],
            functions: [{ anyPlaces: ["return"] }],
          }
        : {}),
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
  expect(log).toContain("--files *.py --files more/*.py");
  expect(log).toContain(`--tests ${tree.path}/tests --tests ${tree.path}/other`);
  expect(
    log.match(/--interpreter 3.13=\/some path\/python --interpreter 3.14=\/another\/python/g),
  ).toHaveLength(5);
  expect(log.match(/--static-only 3.7 --static-only 3.8/g)).toHaveLength(5);
  expect(log.split(`--python-path ${tree.path}/src --python-path ${tree.path}/more`)).toHaveLength(
    9,
  );
  for (const text of [
    "--cd",
    tree.path,
    "--in-process",
    "--prompt -",
    "--format result-json",
    "fail-on-ask",
    "--no-subagents",
    "--no-memory-auto-save",
    "--max-model-requests 40",
    "--timeout 600",
    "--hooks-config",
    `HOME=${state}/`,
    `TIRION_HOME=${state}/`,
    "TMPDIR=",
    "TIRION_SETTINGS_PATH=",
  ])
    expect(log).toContain(text);
}, 15000);
