import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scriptedModel } from "@future-agi/omega-core/testing";
import { acquireLock, fileJournal, git, sqliteState, writeJson } from "@night-typist/adapters";
import { morningFacts, renderMorning } from "@night-typist/application";
import { expect, it, onTestFinished, vi } from "vitest";
import { main } from "../src/cli.ts";
import { shiftEvent } from "../src/crew.ts";
import { finishMorning } from "../src/morning.ts";
import { reporter } from "../src/reporter.ts";

it("uses the sealed note even if the process dies between hand_over and its journal entry", async () => {
  const { root, out, read, journal, facts } = setup();
  const common = sqliteState(join(root, ".local", "test"));
  common.put("finishing", facts);
  const model = scriptedModel({ turns: [answer(good)] });
  vi.spyOn(journal, "append").mockRejectedValueOnce(new Error("power loss"));
  await expect(reporter(facts, common, journal, true, model)).rejects.toThrow("power loss");
  common.close();
  expect(await main(["report", "--shift", "test"], root)).toBe(0);
  const page = read("report.html");
  expect(page).toContain(good);
  const resumed = sqliteState(join(root, ".local", "test"));
  try {
    expect(await finishMorning(out, facts, resumed, journal, true)).toBe(0);
    expect(read("report.html")).toEqual(page);
    expect((await journal.list()).filter((e) => e.step === "reporter")).toHaveLength(1);
    expect(resumed.get("finishing")).toBeNull();
  } finally {
    resumed.close();
  }
});

it("requires a start in hand_over and sends back the chosen state, not the rejected claim", async () => {
  const { store, journal, facts } = setup();
  const model = scriptedModel({
    turns: [
      { toolCalls: [{ id: "missing", name: "hand_over", arguments: { note: good } }] },
      answer("Start with #12. It already merged. Look again."),
      answer(good),
    ],
  });
  expect((await reporter(facts, store, journal, false, model)).note).toBe(good);
  expect(model.calls).toBe(3);
  expect(JSON.stringify(model.requests[0]?.tools)).toContain("start");
  expect(JSON.stringify(model.requests[1]?.messages)).toMatch(/Please revise.*start.*#12/);
  expect(JSON.stringify(model.requests[2]?.messages)).toMatch(
    /Please revise.*#12.*needs a decision/,
  );
  expect(JSON.stringify(await journal.list())).not.toContain("Look again");
});

it("reads supervisor crash lines and tolerates a legacy journal with no manifest", async () => {
  const { root, out, read, journal } = setup();
  await journal.append(shiftEvent("resume", "resumed", { target: "demo" }));
  await journal.append(shiftEvent("resume", "resumed", { target: "demo" }));
  appendFileSync(
    join(out, "crashes.log"),
    "2026-01-01T04:05:06Z exit 137\n2026-01-01T06:08:09Z exit 137\ntorn",
  );
  expect(await main(["report", "--shift", "test"], root)).toBe(0);
  expect(read("report.md")).toContain("2 crashes");
  expect(read("report.md")).toContain("demo");
});

function setup() {
  const root = mkdtempSync(join(tmpdir(), "morning-"));
  const out = join(root, "runs", "test");
  const state = join(root, ".local", "test", "demo");
  mkdirSync(state, { recursive: true });
  const store = sqliteState(state);
  const journal = fileJournal(out);
  const facts = morningFacts(
    [
      {
        name: "demo",
        batches: [
          {
            batchId: "parse",
            file: "parse.py",
            state: "parked",
            functions: [],
            attempts: [],
            note: null,
            decision: null,
            pullRequest: { number: 12, state: "open", url: "local:12", baseSha: "a", headSha: "b" },
          },
        ],
        survey: { before: 1, total: 1 },
      },
    ],
    [],
    "UTC",
  );
  const read = (file: string) => readFileSync(join(out, file), "utf8");
  onTestFinished(() => {
    store.close();
    rmSync(root, { recursive: true, force: true });
  });
  return { root, store, journal, facts, out, read };
}
const answer = (note: string) => ({
  toolCalls: [{ id: "note", name: "hand_over", arguments: { start: "s1", note } }],
});
const good = "Start with #12. The crew left it for review. Decide whether to leave it unchanged.";
it("offers only hand_over to Omega, gives the reason once and seals the corrected answer before replay", async () => {
  const { store, journal, facts } = setup();
  const model = scriptedModel({
    turns: [answer("We merged 999. Check them. Go on."), answer(good)],
  });
  const note = await reporter(facts, store, journal, true, model);
  expect(note).toEqual({ note: good, catch: "", author: "Reporter" });
  expect(model.calls).toBe(2);
  expect(model.requests[0]?.tools.map((t) => t.name)).toEqual(["hand_over"]);
  expect(JSON.stringify(model.requests[0]?.tools)).not.toContain("catch");
  expect(JSON.stringify(model.requests[0]?.messages)).not.toMatch(
    /"(?:totals|catches|unseen|omitted|pulls|names|decisions)"/,
  );
  expect(JSON.stringify(model.requests[0]?.messages)).toContain("demo");
  expect(JSON.stringify(model.requests[1]?.messages)).toContain("number");
  expect(await reporter(facts, store, journal, true, model)).toEqual(note);
  expect(model.calls).toBe(2);
  expect(renderMorning(facts, note).html).toContain("Reporter");
});
it("separates the findings from the prose and requires the selected identifier only when there's a choice", async () => {
  const { store, journal, facts } = setup();
  const finding = {
    id: "demo/b/1",
    library: "demo",
    file: "parse.py",
    pr: null,
    kind: "rejected" as const,
    message: "parse returned None.",
    head: null,
    check: "Witness",
    pick: "demo/b/1",
    priority: 3,
    outcome: "Revised.",
  };
  const model = scriptedModel({
    turns: [
      answer(good),
      {
        toolCalls: [
          {
            id: "note",
            name: "hand_over",
            arguments: { start: "s1", note: good, catch: finding.id },
          },
        ],
      },
    ],
  });
  const note = await reporter({ ...facts, catches: [finding] }, store, journal, false, model);
  expect(note.catch).toBe(finding.id);
  expect(JSON.stringify(model.requests[0]?.tools)).toContain("catch");
  expect(JSON.stringify(model.requests[0]?.messages)).toContain("Findings to choose from");
  expect(model.calls).toBe(2);
});
it("keeps the recorded handover valid with or without a place to start", async () => {
  const { store, journal, facts } = setup();
  const scripted = await reporter(facts, store, journal, true);
  expect(scripted.author).toBe("Reporter");
  expect(scripted.note).toContain("`parse.py`");
  const empty = morningFacts([], [], "UTC");
  const note = await reporter(empty, store, journal, true);
  expect(note.author).toBe("Reporter");
  expect(note.note).toContain("Nothing merged.");
  expect((await journal.list()).map((e) => e.outcome)).toEqual(["Reporter", "Reporter"]);
});

it("does not ask for a live note when there is no start or catch to choose", async () => {
  const { store, journal } = setup();
  const empty = morningFacts([], [], "UTC");
  const model = scriptedModel({ turns: [answer(good), answer(good), answer(good)] });
  const note = await reporter(empty, store, journal, false, model);
  expect(note.author).toBe("fallback");
  expect(note.note).not.toContain("#12");
  expect(model.calls).toBe(0);
});

it("records each refusal without publishing rejected prose, then accepts a third try", async () => {
  const { store, journal, facts } = setup();
  const model = scriptedModel({ turns: [answer("One line."), answer("<bad>"), answer(good)] });
  const note = await reporter(facts, store, journal, true, model);
  expect(note).toMatchObject({ author: "Reporter", note: good });
  const events = await journal.list();
  expect(events.map((e) => e.outcome)).toEqual(["refused", "refused", "Reporter"]);
  for (const [i, event] of events.slice(0, 2).entries()) {
    expect(event.evidence.reason).toBeTruthy();
    expect(JSON.stringify(model.requests[i + 1]?.messages)).toContain(event.evidence.reason);
  }
  expect(JSON.stringify(events)).not.toContain("<bad>");
  expect(await reporter(facts, store, journal, true, model)).toEqual(note);
  expect(model.calls).toBe(3);
  expect(await journal.list()).toEqual(events);
});
it("journals and stores a factual fallback after three bad responses", async () => {
  const { store, journal, facts } = setup();
  const model = scriptedModel({ turns: ["no tool", answer("<bad>"), answer("Too short.")] });
  const note = await reporter(facts, store, journal, true, model);
  expect(model.calls).toBe(3);
  expect(note.author).toBe("fallback");
  expect((await journal.list()).map((e) => e.outcome)).toEqual([
    "refused",
    "refused",
    "refused",
    "fallback",
  ]);
  expect((await journal.list()).at(-1)).toMatchObject({ step: "reporter", outcome: "fallback" });
  expect(await reporter(facts, store, journal, true, model)).toEqual(note);
  expect(model.calls).toBe(3);
});
it("rebuilds the current unfinished shift from SQLite without the model, stale summaries or journal repairs", async () => {
  const { root, store, journal, out, read } = setup();
  await store.savePlan(
    { id: "test", startedAt: "start", planned: 0, parked: 0, survey: { before: 23, total: 23 } },
    [],
  );
  await journal.append(
    shiftEvent("summary", "reported", {
      report: JSON.stringify({ parts: [], endReason: "interrupted" }),
    }),
  );
  await journal.append(
    shiftEvent("start_shift", "resumed", {
      targets: JSON.stringify([{ name: "demo", project: "org_demo" }]),
      zone: "UTC",
    }),
  );
  appendFileSync(join(out, "events.jsonl"), '{"torn":');
  const log = read("events.jsonl");
  const build = () => main(["report", "--shift", "test"], root);
  expect(await build()).toBe(0);
  const files = ["report.md", "report.html", "ledger.md"];
  const reports = files.map(read);
  expect(reports[0]).toContain("23");
  expect(reports[1]).toContain("still running");
  expect(await build()).toBe(0);
  expect(files.map(read)).toEqual(reports);
  expect(read("events.jsonl")).toBe(log);
});
it.each(["plan", "claim"])(
  "reconstructs the opening survey from the %s SHA without checking out the shift clone",
  async (source) => {
    const { root, store, journal, out, read } = setup();
    const repo = join(root, ".local/test/demo/repo");
    mkdirSync(repo);
    await git(repo, "init", "-b", "main");
    const file = join(repo, "example.py");
    appendFileSync(file, "def old(x: int) -> int: return x\ndef new(x): return x\n");
    await git(repo, "add", "example.py");
    await git(
      repo,
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@localhost",
      "commit",
      "-m",
      "opening",
    );
    const sha = await git(repo, "rev-parse", "HEAD");
    appendFileSync(file, "def later(x): return x\n");
    await store.savePlan(
      {
        id: "test",
        startedAt: "then",
        planned: 1,
        parked: 0,
        ...(source === "plan" ? { baseSha: sha } : {}),
      },
      [],
    );
    await journal.append(
      shiftEvent("claim", "claimed", {
        target: "demo",
        baseSha: source === "claim" ? sha : "a".repeat(40),
      }),
    );
    const config = join(root, "config.json");
    writeJson(config, {
      targets: [
        {
          name: "demo",
          fork: "org/demo",
          base: "main",
          project: "org_demo",
          files: ["*.py"],
          tests: ["tests"],
          minPython: "3.10",
          maxFunctions: 2,
        },
      ],
    });
    const log = read("events.jsonl");
    expect(await main(["report", "--shift", "test", "--config", config], root)).toBe(0);
    const page = read("report.md");
    expect(page).toContain("| 1 | 1 | 0 | 0 | 1 |");
    expect(read("ledger.md")).toContain("computed later");
    expect(read("ledger.md")).toContain(sha.slice(0, 8));
    expect(readFileSync(file, "utf8")).toContain("later");
    expect(read("events.jsonl")).toBe(log);
    expect((await store.loadPlan("test"))?.survey).toBeUndefined();
    rmSync(repo, { recursive: true });
    expect(await main(["report", "--shift", "test"], root)).toBe(0);
    expect(read("report.md")).toBe(page);
    expect(readFileSync(join(out, "survey-demo.json"), "utf8")).toContain(sha);
  },
  15000,
);

async function mergedFixture() {
  const f = setup(),
    state = join(f.root, ".local/test"),
    repo = join(state, "demo/repo");
  mkdirSync(repo);
  await git(repo, "init", "-b", "main");
  const commit = async (text: string) => {
    writeFileSync(join(repo, "example.py"), text);
    await git(repo, "add", ".");
    await git(
      repo,
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@localhost",
      "commit",
      "-m",
      "test",
    );
    return git(repo, "rev-parse", "HEAD");
  };
  const base = await commit("def example(x): return x\n");
  const head = await commit("from typing import Any as A\ndef example(x: A) -> int: return x\n");
  const later = await commit("def example(x: str) -> str: return x\n");
  const certificate = {
    schemaVersion: 1,
    headSha: head,
    baseSha: base,
    verdict: "certified" as const,
    file: "example.py",
    minPython: "3.11",
    anyCount: 0,
    tools: {},
    astSha256: "x",
    fileSha256: "y",
    reasons: [],
    functions: [{ qualname: "example", annotated: true, witnessed: true, line: 2 }],
    checks: [
      "scope",
      "syntax",
      "same_program",
      "comments",
      "mypy",
      "tests",
      "runtime_evidence",
    ].map((name) => ({ name, status: "passed" as const })),
  };
  const pr = {
    number: 1,
    url: "local:1",
    state: "merged" as const,
    headSha: head,
    baseSha: base,
    mergeReceipt: head,
  };
  const batch = {
    batchId: "x",
    file: "example.py",
    functions: [{ qualname: "example", line: 1, complexity: 1, annotated: false }],
    state: "merged" as const,
    pullRequest: pr,
    attempts: [
      { number: 1, baseSha: base, headSha: head, certificate, reason: null, tokensUsed: 0 },
    ],
    decision: null,
    note: null,
  };
  await f.store.savePlan({ id: "test", startedAt: "then", baseSha: base, planned: 1, parked: 0 }, [
    batch,
  ]);
  await f.journal.append({
    ...shiftEvent("record", "merged", { target: "demo", headSha: head }),
    batch: "x",
  });
  const stubs = { package: "types-demo", version: "1.0", sha256: ["a".repeat(64)] };
  const target = {
    name: "demo",
    project: "org_demo",
    fork: "org/demo",
    base: "main",
    files: ["*.py"],
    tests: ["tests"],
    pythonPath: ["."],
    minPython: "3.11",
    maxFunctions: 2,
    stubs,
  };
  const common = sqliteState(state);
  common.put("opinionTargets", [target]);
  common.close();
  return { ...f, state, repo, head, base, later, stubs };
}

it("recounts legacy certificates from the merged file, including for a frozen summary", async () => {
  const f = await mergedFixture();
  const facts = morningFacts(
    [{ name: "demo", batches: await f.store.list() }],
    await f.journal.list(),
    "UTC",
  );
  await f.journal.append(shiftEvent("end_shift", "complete"));
  await f.journal.append(shiftEvent("summary", "reported", { report: JSON.stringify({ facts }) }));
  expect(await main(["report", "--shift", "test"], f.root)).toBe(0);
  expect(f.read("report.md")).toContain("1 of 2 new hints say `Any`");
  expect(f.read("ledger.md")).toContain("Any without a reason: example.x");
  expect(await git(f.repo, "rev-parse", "HEAD")).toBe(f.later);
});

it("opens the answer key only after the shift and compares a disposable checkout of the last merge", async () => {
  const f = await mergedFixture();
  const call = () => main(["second-opinion", "--shift", "test"], f.root);
  await expect(call()).rejects.toThrow(/finished shift/);
  await f.journal.append(shiftEvent("end_shift", "complete"));
  await f.journal.append(shiftEvent("summary", "reported", { report: "{}" }));
  const unlock = acquireLock(f.state);
  try {
    await expect(call()).rejects.toThrow(/locked/);
  } finally {
    unlock();
  }
  expect(existsSync(join(f.root, ".local/stubs"))).toBe(false);
  const place = {
    file: "example.py",
    qualname: "example",
    line: 2,
    place: "x",
    ours: "A",
    theirs: "Hashable",
    verdict: "gave_up",
  };
  const comparison = {
    schema_version: 1,
    base: f.base,
    head: f.head,
    stubs: { package: f.stubs.package, version: "1.0" },
    totals: { same: 0, wider: 0, narrower: 0, different: 0, gave_up: 1, open: 0, missing: 0 },
    places: [place],
  };
  const trace = join(f.root, "trace");
  const fake = (data: unknown) =>
    writeFileSync(
      join(f.root, "uv"),
      `#!/bin/sh
case "$1" in
 pip) echo "$*" >> '${trace}'; while [ "$1" != -r ]; do shift; done; cat "$2" >> '${trace}';;
 *) echo "$*" >> '${trace}'; echo '${JSON.stringify(data)}';;
esac\n`,
      { mode: 0o755 },
    );
  vi.stubEnv("PATH", `${f.root}:${process.env.PATH}`);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  writeFileSync(join(f.root, "uv"), "#!/bin/sh\necho 'hash mismatch' >&2\nexit 1\n", {
    mode: 0o755,
  });
  await expect(call()).rejects.toThrow(/verify pinned stubs.*hash mismatch/);
  fake({ ...comparison, head: f.later });
  await expect(call()).rejects.toThrow(/comparison/);
  expect(existsSync(join(f.out, "second-opinion/demo.json"))).toBe(false);
  fake(comparison);
  expect(await call()).toBe(0);
  const commands = readFileSync(trace, "utf8");
  for (const term of [
    "--require-hashes",
    "--no-deps",
    "--only-binary :all:",
    `--target ${f.root}/.local/stubs/`,
    `types-demo==1.0 --hash=sha256:${"a".repeat(64)}`,
    `--base ${f.base}`,
    `--head ${f.head}`,
    "--files *.py",
    "--min-python 3.11",
  ])
    expect(commands).toContain(term);
  expect(JSON.parse(f.read("second-opinion/demo.json"))).toEqual(comparison);
  expect(await git(f.repo, "rev-parse", "HEAD")).toBe(f.later);
  vi.unstubAllEnvs();
  await main(["report", "--shift", "test"], f.root);
  expect(f.read("report.md")).toContain("People have written types");
  expect(f.read("ledger.md")).toContain("Hashable");
  writeJson(join(f.out, "second-opinion/demo.json"), { ...comparison, base: f.later });
  await main(["report", "--shift", "test"], f.root);
  expect(f.read("report.md")).not.toContain("People have written types");
});

it("uses explicit post-shift pins for old plans and skips targets without a merge", async () => {
  const { root, journal } = setup();
  const call = (id: string) =>
    main(["second-opinion", "--shift", id, "--config", "config.json"], root);
  await expect(call("unknown")).rejects.toThrow("Unknown shift");
  await journal.append(shiftEvent("summary", "reported", { report: "{}" }));
  writeFileSync(join(root, "config.json"), readFileSync("shifts/night-1.json"));
  expect(await call("test")).toBe(0);
  expect(existsSync(join(root, ".local/stubs"))).toBe(false);
});
it("keeps counts unknown when the recorded base isn't available locally", async () => {
  const { root, store, read } = setup();
  const repo = join(root, ".local/test/demo/repo");
  mkdirSync(repo);
  await git(repo, "init", "-b", "main");
  await store.savePlan(
    { id: "test", startedAt: "then", baseSha: "f".repeat(40), planned: 1, parked: 0 },
    [],
  );
  writeJson(join(root, "config.json"), {
    targets: [
      {
        name: "demo",
        fork: "org/demo",
        base: "main",
        project: "org_demo",
        files: ["*.py"],
        tests: ["tests"],
        minPython: "3.10",
        maxFunctions: 2,
      },
    ],
  });
  expect(await main(["report", "--shift", "test", "--config", "config.json"], root)).toBe(0);
  expect(read("report.md")).toContain("Unknown");
  expect(read("ledger.md")).not.toContain("computed later");
});
it("can still read a public record from before opening surveys were stored", async () => {
  const { root, journal, out, read } = setup();
  const sha = "a".repeat(40);
  const info = {
    target: "other",
    file: "x.py",
    headSha: sha,
    pullRequest: "https://forge.example/pr/42",
  };
  const event = { ...shiftEvent("record", "merged", info), batch: "x", attempt: 1, type: "batch" };
  await journal.append({
    ...event,
    step: "typist",
    evidence: { ...info, detail: "1 functions, 9 s" },
  });
  await journal.append(event);
  mkdirSync(join(out, "certificates"));
  writeJson(join(out, "certificates", `${sha}.json`), {
    ...info,
    verdict: "certified",
    checks: [],
    functions: [],
    anyCount: 0,
  });
  await journal.append(shiftEvent("end_shift", "complete"));
  await journal.append(
    shiftEvent("summary", "reported", {
      report: JSON.stringify({
        parts: [
          {
            name: "other",
            data: {
              omitted: [],
              numbers: { typed: 1, merged: 1, parked: 0, attempts: 1, tokensUsed: 0 },
            },
          },
        ],
        endReason: "complete",
      }),
    }),
  );
  expect(await main(["report", "--shift", "test"], root)).toBe(0);
  expect(read("report.md")).toContain("1 function got type hints");
  expect(read("ledger.md")).toContain(info.pullRequest);
  expect(read("report.html")).not.toContain("still running");
  await journal.append({ ...event, step: "await_gate", outcome: "passed" });
  await journal.append(shiftEvent("end_shift", "complete"));
  writeJson(join(root, "config.json"), {
    targets: [
      {
        name: "other",
        fork: "org/other",
        base: "main",
        project: "org_other",
        files: ["*.py"],
        tests: ["tests"],
        minPython: "3.10",
        maxFunctions: 2,
      },
    ],
  });
  expect(await main(["report", "--shift", "test", "--config", "config.json"], root)).toBe(0);
  expect(read("ledger.md")).toContain("dashboard?id=org_other&pullRequest=42");
});
