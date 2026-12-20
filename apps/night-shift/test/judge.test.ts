import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, relative, resolve } from "node:path";
import { git, readJson, readRecording, writeJson } from "@night-typist/adapters";
import { expect, it, onTestFinished, vi } from "vitest";
import { track } from "../src/judge-evidence.ts";
import { audit, expected, type Point, resumeText, schedule } from "../src/judge-proof.ts";
import { judge, observe, requirements } from "../src/judge-run.ts";
import { applyEdit, finishEdit } from "../src/recorded-typist.ts";
import { stopRecorded } from "../src/replay.ts";

const source = readRecording(resolve("shifts/judge/recording.json"));
const sample = source.batches.find((b) => b.outcome === "merged" && b.attempts.length === 1);
if (!sample) throw new Error("Need a single-attempt example");
const id = sample.batchId;
const take = { ...source, batches: [sample] };
const point = (step: string): Point => ({ batchId: id, attempt: 1, step });

it("distinguishes a retry from a duplicate and checks identities, not just totals", () => {
  const attempt = sample.attempts[0];
  if (!attempt) throw new Error();
  const other = {
    ...sample,
    batchId: "second",
    outcome: "parked" as const,
    attempts: [{ ...attempt, gate: null }, attempt, attempt],
  };
  const plan = expected([sample, other]);
  expect(plan).toEqual({
    runs: [`${id}#1`, "second#1", "second#2", "second#3"],
    pushes: [`${id}#1`, "second#2", "second#3"],
    opens: [id, "second"],
    merges: [id],
  });
  expect(audit(plan, plan, []).ok).toBe(true);
  for (const key of ["runs", "pushes", "opens", "merges"] as const) {
    const missing = audit(plan, { ...plan, [key]: plan[key].slice(1) }, []);
    expect(missing.ok).toBe(false);
    expect(missing.text).toContain("missing");
    expect(audit(plan, { ...plan, [key]: [...plan[key], ...plan[key]] }, []).ok).toBe(false);
  }
  expect(audit(plan, { ...plan, opens: [id, id] }, []).ok).toBe(false);
  const repeated = { ...plan, runs: [...plan.runs, `${id}#1`] };
  const cut = { ...point("annotate"), interrupted: true };
  expect(audit(plan, repeated, [cut]).ok).toBe(true);
  expect(audit(plan, repeated, [cut]).text).toContain("half-way");
  expect(audit(plan, repeated, [cut]).text).toMatch(/Typist runs\s+4\s+5\s+0\s+.*half-way/);
  expect(audit(plan, repeated, [point("annotate")]).ok).toBe(false);
  expect(audit(plan, repeated, [{ ...cut, batchId: "other" }]).ok).toBe(false);
});
it("describes only checkpointed work, preserving retry numbers", () => {
  const lines = resumeText({ ...point("certify"), attempt: 2 }, [
    { ...point("record"), batchId: "last" },
    point("dispatch"),
    point("annotate"),
  ]);
  for (const term of ["certify", id, "last", "dispatch", "annotate", "attempt 2", "will not"])
    expect(lines).toContain(term);
  expect(resumeText(null, [])).toContain("between");
});
it("chooses reproducible ordered windows including repeated cuts for a small recording", () => {
  const plan = schedule(take.batches, 8, 7);
  expect(plan).toHaveLength(8);
  expect(plan).toEqual(schedule(take.batches, 8, 7));
  expect(plan).not.toEqual(schedule(take.batches, 8, 8));
  expect(plan.map((p) => p.step)).toEqual([
    ...Array(5).fill("annotate"),
    "certify",
    "publish",
    "merge",
  ]);
  expect(schedule(source.batches, 2, 1)).toHaveLength(2);
  expect(() => schedule([], 1, 4)).toThrow(/No recorded edits/);
  const parked = {
    ...sample,
    outcome: "parked" as const,
    attempts: [{ patch: "", gate: null, pullRequest: null, review: null }],
  };
  expect(expected([parked])).toEqual({ runs: [`${id}#1`], opens: [], pushes: [], merges: [] });
  expect(() => schedule([parked], 1, 4)).toThrow(/No recorded edits/);
});
it("fails before starting with a short install hint or invalid options", async () => {
  expect(requirements(24, true)).toMatch(/install.*Node.*26/i);
  expect(requirements(26, false)).toMatch(/install.*uv/i);
  for (const args of [
    ["--auto", "-2"],
    ["--auto", "1.5"],
    ["--seed", "bad"],
    ["--seed", "123"],
    ["--unknown"],
  ])
    await expect(judge(args)).rejects.toThrow();
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "judge-")),
    dir = join(root, "shifts/judge");
  mkdirSync(dir, { recursive: true });
  copyFileSync(resolve("shifts/judge/base.bundle"), join(dir, "base.bundle"));
  writeJson(join(dir, "recording.json"), take);
  onTestFinished(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });
  return { root, state: join(root, ".local/judge", take.target.name) };
}
it("the writer exposes half a real file until the edit finishes, including its own independent receipt", async () => {
  const { root } = fixture();
  const tree = join(root, "copy"),
    pid = join(root, "pid"),
    receipt = join(root, "run.json");
  await git(root, "clone", join(root, "shifts/judge/base.bundle"), tree);
  const input = { batchId: id, attempt: 1, file: sample.file, patch: sample.attempts[0]?.patch };
  await expect(applyEdit([], "{}")).rejects.toThrow(/paths/);
  const done = applyEdit([pid, receipt, tree], JSON.stringify(input));
  const half = readFileSync(join(tree, input.file));
  expect(readJson(receipt)).toEqual({ batchId: id, attempt: 1 });
  await done;
  const whole = readFileSync(join(tree, input.file));
  expect(half).toEqual(whole.subarray(0, Math.floor(whole.length / 2)));
  expect(await git(tree, "diff")).toBe("");
  expect(await git(tree, "diff", "--cached")).toBe(input.patch?.trimEnd());
  await applyEdit([pid, join(root, "none"), tree], JSON.stringify({ ...input, patch: "" }));
  expect(readFileSync(join(tree, input.file))).toEqual(whole);
}, 10000);

it("does not delete unrelated data, resume with a different recording or need the forge before the first PR", async () => {
  const { root, state } = fixture();
  const dir = join(state, ".."),
    out = join(root, "out");
  mkdirSync(dir, { recursive: true });
  const unrelated = join(dir, "state.sqlite");
  writeFileSync(unrelated, "other");
  await expect(track(dir, out, take, true)).rejects.toThrow(/refusing/);
  expect(readFileSync(unrelated, "utf8")).toBe("other");
  rmSync(unrelated);
  await track(dir, out, take, false);
  mkdirSync(state);
  writeJson(join(state, "answers.json"), { ...take, shift: "other" });
  await expect(track(dir, out, take, false)).rejects.toThrow(/changed/);
  await git(state, "clone", "--bare", join(root, "shifts/judge/base.bundle"), "remote.git");
  expect(await observe(state, take.target.base)).toEqual({
    runs: [],
    opens: [],
    pushes: [],
    merges: [],
  });
  mkdirSync(join(state, "trees/spare"), { recursive: true });
  await track(dir, out, take, true);
  expect(existsSync(state)).toBe(false);
});

it("distinguishes a refused uv from a missing one before touching judge state", async () => {
  const { root, state } = fixture();
  vi.stubEnv("PATH", root);
  await expect(judge([], root)).rejects.toThrow(/Install uv/);
  const uv = join(root, "uv");
  writeFileSync(uv, "#!/bin/sh\nexit 1");
  chmodSync(uv, 0o777);
  await expect(judge([], root)).rejects.toThrow(`${uv} is writable by everybody`);
  expect(existsSync(state)).toBe(false);
});

it("accepts a group-writable uv and bin directory and reports a failed frozen install", async () => {
  const { root, state } = fixture();
  const bin = join(root, ".local/bin"),
    uv = join(bin, "uv");
  mkdirSync(bin, { recursive: true });
  vi.stubEnv("PATH", bin);
  writeFileSync(
    uv,
    `#!/bin/sh
case "$1" in
  --version) exit 0;;
  python) echo '[]'; exit 0;;
esac
echo unavailable >&2
exit 1`,
  );
  chmodSync(bin, 0o775);
  chmodSync(uv, 0o775);
  await expect(judge([], root)).rejects.toThrow("Witness setup failed: unavailable");
  expect(existsSync(state)).toBe(false);
});

it("uses a private judge directory for every uv call, never the caller's TMPDIR", async () => {
  const { root } = fixture();
  const log = join(root, "tmpdirs");
  vi.stubEnv("TMPDIR", root);
  vi.stubEnv("PATH", root);
  writeFileSync(
    join(root, "uv"),
    `#!/bin/sh
  echo "$TMPDIR" >> '${log}'
  if [ "$1" = --version ]; then exit 0; fi
  if [ "$1" = python ]; then echo '[]'; exit 0; fi
  echo 'setup stopped' >&2
  exit 1`,
    { mode: 0o755 },
  );
  await expect(judge([], root)).rejects.toThrow(/setup stopped/);
  const dirs = readFileSync(log, "utf8").trim().split("\n");
  expect(dirs).toHaveLength(4);
  for (const dir of dirs) {
    expect(dir.startsWith(join(root, ".local/judge/"))).toBe(true);
    expect(statSync(dir).mode & 0o777).toBe(0o700);
  }
});

function installed(version: string) {
  return {
    implementation: "cpython",
    variant: "default",
    version: `${version}.1`,
    path: process.execPath,
  };
}

function provision(inventory: string) {
  const { root, state } = fixture();
  const trace = join(root, "trace");
  vi.stubEnv("PATH", root);
  vi.spyOn(console, "log").mockImplementation((line) => {
    if (line.includes("downloading")) writeFileSync(trace, `${line}\n`, { flag: "a" });
  });
  writeFileSync(
    join(root, "uv"),
    `#!/bin/sh
  echo "$*" >> '${trace}'
  case "$1 $2" in
    '--version ') exit 0;;
    'python list') echo '${inventory}'; exit 0;;
    'python install') echo 'network unavailable' >&2; exit 1;;
    'sync --frozen') echo 'sync reached' >&2; exit 1;;
  esac
  exit 2`,
    { mode: 0o755 },
  );
  return { root, state, log: () => readFileSync(trace, "utf8") };
}

it("announces the missing promised Pythons before one install and explains a download failure", async () => {
  const { root, state, log } = provision("[]");
  await expect(judge([], root)).rejects.toThrow(/download.*3\.10.*3\.14.*network unavailable/i);
  const trace = log();
  expect(trace).toContain("--only-installed");
  expect(trace).toContain("--managed-python");
  expect(trace).toContain("--offline");
  expect(trace).toMatch(
    /The Witness imports the module on every promised Python: downloading 3\.10, 3\.11, 3\.12, 3\.13, 3\.14 with uv, about [1-9]\d* MB, once\.?\npython install 3\.10 3\.11 3\.12 3\.13 3\.14\n$/,
  );
  expect(existsSync(state)).toBe(false);
});

it("skips installed and static-only versions, but not other Python implementations or variants", async () => {
  const { root, log } = provision(
    JSON.stringify([
      { ...installed("3.12"), path: relative(resolve("witness"), process.execPath) },
      { ...installed("3.13"), path: "missing/python" },
      { ...installed("3.13"), implementation: "pypy" },
      { ...installed("3.14"), variant: "freethreaded" },
    ]),
  );
  const target = { ...take.target, minPython: "3.11", staticOnlyPython: ["3.11"] };
  writeJson(join(root, "shifts/judge/recording.json"), { ...take, target });
  await expect(judge([], root)).rejects.toThrow(/network unavailable/);
  expect(log()).toMatch(/downloading 3\.13, 3\.14 with uv.*\npython install 3\.13 3\.14\n$/);
});

it("makes no download or announcement for a complete inventory", async () => {
  const { root, log } = provision(
    JSON.stringify(["3.10", "3.11", "3.12", "3.13", "3.14"].map(installed)),
  );
  await expect(judge([], root)).rejects.toThrow("sync reached");
  expect(log()).not.toMatch(/downloading|python install/);
});

it("does not mistake a malformed inventory for missing interpreters", async () => {
  const { root, log } = provision("not JSON");
  await expect(judge([], root)).rejects.toThrow(/uv python list/);
  expect(log()).not.toContain("python install");
});

it("refuses an existing public or symlinked judge temp directory", async () => {
  const { root } = fixture();
  const tmp = join(root, ".local/judge/.tmp");
  vi.stubEnv("PATH", root);
  mkdirSync(tmp, { recursive: true });
  chmodSync(tmp, 0o755);
  await expect(judge([], root)).rejects.toThrow(/private/i);
  rmSync(tmp, { recursive: true });
  symlinkSync(root, tmp);
  await expect(judge([], root)).rejects.toThrow(/private/i);
});

it("skips unsafe PATH entries for uv and the synchronous Git edit, including in a worktree", async () => {
  const { root } = fixture();
  const bin = join(root, ".local/bin"),
    shared = join(root, "shared"),
    writable = join(root, "writable"),
    rel = join(root, "relative");
  mkdirSync(bin, { recursive: true, mode: 0o755 });
  for (const dir of [shared, writable, rel]) {
    mkdirSync(dir);
    for (const tool of ["uv", "git"]) {
      writeFileSync(join(dir, tool), `#!/bin/sh\necho unsafe >> '${root}/unsafe'\nexit 1`, {
        mode: 0o755,
      });
    }
  }
  chmodSync(shared, 0o777);
  for (const tool of ["uv", "git"]) chmodSync(join(writable, tool), 0o777);
  vi.stubEnv(
    "PATH",
    ["", "relative", relative(process.cwd(), rel), shared, writable, bin].join(delimiter),
  );
  const uv = join(root, "installed-uv");
  writeFileSync(
    uv,
    `#!/bin/sh
  if [ "$1" = --version ]; then exit 0; fi
  echo 'safe uv' >&2
  exit 1`,
    { mode: 0o755 },
  );
  symlinkSync(uv, join(bin, "uv"));
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh\necho "$*" > '${root}/git-args'\n/bin/cat > '${root}/patch'`,
    { mode: 0o755 },
  );
  await expect(judge([], root)).rejects.toThrow(/safe uv/);
  await applyEdit(
    [join(root, "pid"), join(root, "receipt"), root],
    JSON.stringify({ file: "missing.py", patch: "edit" }),
  );
  expect(readFileSync(join(root, "git-args"), "utf8").trim()).toBe("apply --index -");
  expect(readFileSync(join(root, "patch"), "utf8")).toBe("edit");
  expect(existsSync(join(root, "unsafe"))).toBe(false);
});

it("keeps completed batches, recognises a cut only after a writer starts, and stops even without ps", async () => {
  const { root, state } = fixture();
  const dir = join(state, ".."),
    out = join(root, "out");
  mkdirSync(dir, { recursive: true });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const a = await track(dir, out, take, false);
  a.observer.begin("record", "last", 1);
  a.observer.checkpoint();
  a.observer.begin("annotate", id, 1);
  expect(log.mock.calls.flat().join("\n")).toMatch(/record.*\n\n\d\d:\d\d:\d\d annotate/);
  const logs = join(state, "typist-runs"),
    pids = join(state, "pids");
  mkdirSync(logs, { recursive: true });
  mkdirSync(pids);
  writeJson(join(logs, "tree.json"), point("annotate"));
  const b = await track(dir, out, take, false);
  expect(b.cuts).toEqual([{ ...point("annotate"), interrupted: true }]);
  const pid = join(pids, "tree.pid");
  writeFileSync(pid, String(process.pid));
  const edit = finishEdit(pid, process.ppid);
  await stopRecorded(state, join(state, "trees/tree"), b.observer.stopped);
  expect(await edit).toBe(false);
  expect(existsSync(pid)).toBe(false);
  const c = await track(dir, out, take, true);
  expect(c.cuts).toEqual([]);
});

it("pulls the plug in all four windows, then resumes through lost receipts", async () => {
  const { root, state } = fixture();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(await judge(["--fresh", "--auto", "4", "--seed", "7"], root)).toBe(0);
  const lines = log.mock.calls.flat().join("\n");
  for (const [i, step] of ["annotate", "certify", "publish", "merge"].entries())
    expect(lines).toContain(`Cut ${i + 1}/4: ${step} (${id}, attempt 1)`);
  const actual = await observe(state, take.target.base);
  const plan = expected(take.batches);
  expect(actual).toEqual({ ...plan, runs: [...plan.runs, ...plan.runs] });
  const saved = readJson<{ cuts: Point[]; orphans: string[] }>(join(state, "../plug.json"));
  expect(saved.orphans).toHaveLength(1);
  expect(saved.orphans[0]).toContain(id);
  expect(saved.cuts.map((p) => p.step)).toEqual(["annotate", "certify", "publish", "merge"]);
}, 60000);

it("runs the demo, counts Git and forge evidence independently and starts over after completion", async () => {
  const { root, state } = fixture();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(await judge([], root)).toBe(0);
  const text = log.mock.calls.flat().join("\n");
  for (const term of [
    "recorded",
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    "Ctrl+C",
    "kill -9",
    "annotate",
    "certify",
    "merge",
    "Pull requests",
    "repeated",
  ])
    expect(text).toContain(term);
  const file = join(state, "effects.json");
  const effects = readJson<{ opens: string[] }>(file);
  writeJson(file, { ...effects, pushes: [], merges: [], runs: [] });
  const before = await observe(state, take.target.base);
  expect(before).toEqual(expected(take.batches));
  writeJson(file, { ...effects, opens: [] });
  expect(audit(before, await observe(state, take.target.base), []).ok).toBe(false);
  const remote = join(state, "remote.git");
  await git(remote, "update-ref", `refs/heads/nt/${id}`, "HEAD^");
  expect((await observe(state, take.target.base)).pushes).toHaveLength(2);
  await git(remote, "reflog", "expire", "--expire=now", "--all");
  expect((await observe(state, take.target.base)).pushes).toEqual([]);
  expect(readFileSync(join(root, "runs/judge/night-shift.log"), "utf8")).toContain("recorded");
  expect(await judge([], root)).toBe(0);
  expect(await observe(state, take.target.base)).toEqual(before);
}, 60000);
