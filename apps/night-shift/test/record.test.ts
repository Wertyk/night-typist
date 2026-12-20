import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  acquireLock,
  fileJournal,
  git,
  readJson,
  readRecording,
  sqliteState,
  writeJson,
} from "@night-typist/adapters";
import { expect, it, onTestFinished, vi } from "vitest";
import * as agents from "../src/agents.ts";
import { main } from "../src/cli.ts";
import { banner } from "../src/replay.ts";

async function fixture() {
  const root = mkdtempSync(join(tmpdir(), "capture-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const state = join(root, ".local", "night"),
    dir = join(state, "pkg"),
    repo = join(dir, "repo"),
    out = join(root, "take");
  mkdirSync(repo, { recursive: true });
  mkdirSync(join(root, "shifts"));
  const target = {
    name: "pkg",
    fork: "org/pkg",
    project: "org_pkg",
    base: "main",
    files: ["*.py"],
    tests: ["test.py"],
    minPython: "3.10",
    staticOnlyPython: ["3.10"],
    maxFunctions: 1,
  };
  writeJson(join(root, "shifts/night.json"), { targets: [target] });
  await git(repo, "init", "-b", "main");
  writeFileSync(join(repo, "LICENSE"), "keep this");
  writeFileSync(
    join(repo, "test.py"),
    "from lib import f, g\ndef test_calls(): assert f(1) == g(1)\n",
  );
  async function commit(f: string, g: string) {
    writeFileSync(
      join(repo, "lib.py"),
      `from __future__ import annotations\ndef f(${f}: return x\ndef g(${g}: return x\n`,
    );
    await git(repo, "add", ".");
    await git(
      repo,
      "-c",
      "user.name=test",
      "-c",
      "user.email=x@example.org",
      "commit",
      "-m",
      "test",
    );
    return git(repo, "rev-parse", "HEAD");
  }
  const base = await commit("x)", "x)"),
    typed = "x: int) -> int";
  const bad = await commit("x: str) -> str", "x)"),
    first = await commit(typed, "x)"),
    second = await commit(typed, typed);
  const db = sqliteState(dir);
  const ids = ["lib-11111111", "lib-22222222"];
  function batch(batchId: string, index: number) {
    const url = `https://github.com/org/pkg/pull/${index + 1}`;
    const attempts = (index ? [second] : [bad, first]).map((headSha, i) => ({
      number: i + 1,
      headSha,
      baseSha: index ? first : base,
      tokensUsed: 0,
      certificate: null,
      reason: null,
      ...(headSha === bad
        ? {}
        : { gate: { headSha, status: "passed" as const, newIssues: [], oldIssues: [] } }),
    }));
    return {
      batchId,
      file: "lib.py",
      state: "merged" as const,
      functions: [
        { qualname: index ? "g" : "f", line: index + 2, complexity: 1, annotated: false },
      ],
      attempts,
      note: null,
      decision: null,
      pullRequest: {
        number: index + 1,
        baseSha: base,
        headSha: index ? second : first,
        url,
        state: "merged" as const,
      },
    };
  }
  await db.savePlan(
    { id: "night", startedAt: new Date().toISOString(), planned: 2, parked: 0 },
    ids.map(batch).reverse(),
  );
  db.put(
    `dispatch:${ids[0]}`,
    "Careful with /Users/someone/dev and x@example.org, /home/name/src and first.last+tag@sub.example.org",
  );
  db.put(`review:${ids[0]}:1`, { feedback: "Use int" });
  db.close();
  const journal = fileJournal(join(root, "runs/night"));
  const append = (step: string, batch: string | null) =>
    journal.append({
      type: batch ? "batch" : "shift",
      step,
      batch,
      attempt: null,
      outcome: batch ? "merged" : "reported",
      evidence: batch ? { target: "pkg" } : {},
    });
  for (const id of ids) await append("record", id);
  const finish = () => append("summary", null);
  const run = (chosen = ids.toReversed()) =>
    main(
      [
        "record",
        "--shift",
        "night",
        "--target",
        "pkg",
        "--out",
        "take",
        "--batches",
        chosen.join(","),
      ],
      root,
    );
  return { state, dir, root, out, repo, base, finish, run, ids };
}

it("rejects incomplete commands and never treats recorder-only flags as start options", async () => {
  await expect(main(["record", "--shift", "night"])).rejects.toThrow(/Expected record/);
  await expect(main(["start", "--target", "pkg"])).rejects.toThrow(/Unknown option/);
});
it("validates a 200000-character line in under 100 ms and still rejects personal data", () => {
  const root = mkdtempSync(join(tmpdir(), "recording-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "recording.json"),
    data = readRecording("shifts/judge/recording.json");
  const line = "x".repeat(200_000);
  writeJson(file, { ...data, shift: line });
  const start = performance.now();
  const parsed = readRecording(file);
  const elapsed = performance.now() - start;
  expect(parsed.shift).toBe(line);
  expect(elapsed).toBeLessThan(100);
  for (const value of [
    "/Users/person/src",
    "/home/person/src",
    "a@b",
    "first.last+tag@sub.example.org",
    `${line}@example.org`,
  ]) {
    writeJson(file, { ...data, shift: value });
    expect(() => readRecording(file)).toThrow(/Personal/);
  }
});

it("can read a frozen bare archive, including a no-edit attempt, but cannot export back into it", async () => {
  const f = await fixture();
  await git(f.dir, "clone", "--bare", f.repo, "repo.git");
  const events = readFileSync(join(f.root, "runs/night/events.jsonl"));
  writeFileSync(join(f.state, "events.jsonl"), events);
  const args = [
    "record",
    "--shift",
    "night",
    "--config",
    "shifts/night.json",
    "--target",
    "pkg",
    "--batches",
    "lib-11111111",
    "--out",
  ];
  await expect(main([...args, ".local/night"], f.root)).rejects.toThrow(/inside source/);
  const db = sqliteState(f.dir);
  const first = await db.load("lib-11111111");
  if (!first) throw new Error();
  await db.save({
    ...first,
    attempts: first.attempts.map((a) => (a.number === 1 ? { ...a, headSha: null } : a)),
  });
  db.close();
  expect(await main([...args, "take"], f.root)).toBe(0);
  const input = readRecording(join(f.out, "recording.json"));
  expect(input.snapshot).toBe(true);
  expect(input.batches[0]?.attempts[0]?.patch).toBe("");
  const file = join(f.out, "bad.json");
  writeJson(file, { ...input, shift: "/home/person/private" });
  expect(() => readRecording(file)).toThrow(/Personal/);
});

it("captures in journal order, tries retries on fresh bases, validates and leaves the source untouched", async () => {
  const f = await fixture();
  await f.finish();
  const db = join(f.dir, "state.sqlite"),
    before = readFileSync(db);
  const refs = await git(f.repo, "show-ref");
  expect(await f.run()).toBe(0);
  expect(readFileSync(db)).toEqual(before);
  expect(await git(f.repo, "show-ref")).toBe(refs);
  const file = join(f.out, "recording.json"),
    data = readRecording(file);
  expect(data.batches.map((b) => b.batchId)).toEqual(f.ids);
  expect(data.baseSha).toBe(f.base);
  expect(data.target.staticOnlyPython).toEqual(["3.10"]);
  expect(data.target).not.toHaveProperty("witnessProject");
  expect(data.target).not.toHaveProperty("email");
  for (const version of ["3.9", "3.15", "typo"]) {
    writeJson(file, { ...data, target: { ...data.target, staticOnlyPython: [version] } });
    expect(() => readRecording(file)).toThrow(/staticOnlyPython/);
  }
  writeJson(file, data);
  expect(data.batches[0]?.attempts[0]?.review).toEqual({ feedback: "Use int" });
  expect(data.batches[0]?.brief).toBe(
    "Careful with [redacted]/dev and [redacted], [redacted]/src and [redacted]",
  );
  expect(JSON.stringify(data)).not.toMatch(/someone|\w@\w|\.local/);
  await git(f.root, "clone", join(f.out, "base.bundle"), "copy");
  const copy = join(f.root, "copy");
  expect(await git(copy, "rev-list", "--count", "--all")).toBe("1");
  expect(await git(copy, "rev-parse", "HEAD^{tree}")).toBe(
    await git(f.repo, "rev-parse", `${f.base}^{tree}`),
  );
  expect(await git(copy, "show", "HEAD:LICENSE")).toBe("keep this");
  expect(await git(copy, "log", "--format=%ae %ce")).not.toContain("@");
  writeJson(file, { ...readJson<object>(file), batches: [{ batchId: "../outside" }] });
  expect(() => readRecording(file)).toThrow();
}, 15000);

it("replays real edits through the supervisor, Witness and reviewer, using the bundle instead of the source", async () => {
  const f = await fixture();
  await f.finish();
  await f.run();
  rmSync(f.repo, { recursive: true });
  const recordings = join(f.out, "recording.json"),
    { target } = readRecording(recordings);
  writeJson(join(f.root, "play.json"), { targets: [{ ...target, recordings }] });
  const log = vi.spyOn(console, "log");
  const provider = vi.spyOn(agents, "provider");
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  expect(
    await main(
      ["start", "--local", "--config", "play.json", "--shift", "play", "--max-batches", "1"],
      f.root,
    ),
  ).toBe(0);
  expect(log).toHaveBeenCalledWith(banner.join("\n"));
  expect(provider.mock.calls.some(([local]) => !local)).toBe(false);
  const page = readFileSync(join(f.root, "runs/play/report.md"), "utf8");
  expect(page).toContain(
    "The shift has ended. The ledger links the merged changes to their checks.",
  );
  expect(page).toContain("Written by the Reporter");
  const state = join(f.root, ".local/play/pkg"),
    remote = join(state, "remote.git");
  const db = sqliteState(state);
  try {
    const [one, two] = await db.list();
    expect(one?.state).toBe("merged");
    expect(two?.state).toBe("planned");
    expect(one?.attempts.map((a) => a.certificate?.verdict)).toEqual(["rejected", "certified"]);
    expect(one?.attempts[1]?.certificate?.tools).toHaveProperty("mypy");
    expect(one?.attempts[1]?.certificate?.staticOnlyVersions).toEqual(["3.10"]);
    expect(db.get("dispatch:lib-11111111")).toContain("Careful");
    expect(db.get("review:lib-11111111:1")).toEqual({ feedback: "Use int" });
  } finally {
    db.close();
  }
  expect(await git(remote, "rev-parse", "main")).not.toBe(
    await git(remote, "rev-parse", "nt/lib-11111111"),
  );
  expect(await git(remote, "log", "-1", "--format=%B")).toContain("Batch: lib-11111111");
  expect(await git(remote, "reflog", "show", "--format=%H", "nt/lib-11111111")).toMatch(
    /^[a-f0-9]{40}$/,
  );
}, 60000);

it("rejects unfinished, locked, unknown, duplicate and context-dependent selections", async () => {
  const f = await fixture();
  await expect(f.run()).rejects.toThrow(/finished|running/);
  await f.finish();
  const release = acquireLock(f.state);
  try {
    await expect(f.run()).rejects.toThrow(/running/);
  } finally {
    release();
  }
  await expect(f.run(["unknown"])).rejects.toThrow(/unknown/);
  await expect(f.run([...f.ids, ...f.ids])).rejects.toThrow(/duplicate/i);
  expect(existsSync(join(f.out, "base.bundle"))).toBe(false);
  const db = sqliteState(f.dir);
  db.put("active", { batchId: "still-running" });
  await expect(f.run()).rejects.toThrow(/active batch/);
  db.put("active", null);
  const second = await db.load("lib-22222222");
  if (!second) throw new Error();
  await db.save({ ...second, attempts: second.attempts.map((a) => ({ ...a, baseSha: f.base })) });
  db.close();
  await expect(f.run()).rejects.toThrow(/lib-22222222/);
  expect(existsSync(join(f.out, "recording.json"))).toBe(false);
}, 15000);
