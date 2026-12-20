import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  acquireLock,
  Misconfiguration,
  readJson,
  sqliteState,
  writeJson,
} from "@night-typist/adapters";
import { expect, it, onTestFinished, vi } from "vitest";
import { pauseMs } from "../src/actions.ts";
import { main } from "../src/cli.ts";
import * as probes from "../src/doctor.ts";
import { ShiftEnded } from "../src/outages.ts";
import { typistBrief } from "../src/typist-brief.ts";

const batch = {
  batchId: "sample-abcd1234",
  file: "sample.py",
  functions: [{ qualname: "C.f", complexity: 4, line: 5, annotated: false }],
};
it("always gives the standard brief, even on a retry", () => {
  const basic = typistBrief(batch, "3.7", "pick the small one");
  for (const term of [
    "C.f",
    "sample.py",
    "nothing else",
    "3.7",
    "from __future__ import annotations",
    "docstring",
    "3.13",
    "typing",
    "collections.abc",
    "private TypeVar",
    "cast",
    "type: ignore",
    "Any",
    "_items: List[int] = []",
    "return None, None",
    "Iterator",
    "Generator",
    "pick the small one",
    "./.typist/check sample.py",
    "CERTIFIED",
    "NEEDS HUMAN",
    "no network",
    "do not install",
    "do not look for tools elsewhere",
    "leave out",
    "OMITTED",
    "ANY qualified.name.place: reason",
    "Hashable",
    "Callable[[_K], _V]",
    "Mapping[_K, _V]",
    "Iterable[_T]",
    "object",
    "without remarks",
    "first try without Any",
    "duck-typed",
  ])
    expect(basic).toContain(term);
  const [rules, why] = basic.split("Why this batch");
  expect(rules).toContain("ANY qualified.name.place: reason");
  expect(why).toMatch(/rules above win/i);
  expect(why?.trim().endsWith("pick the small one")).toBe(true);
  expect(basic).not.toContain("Dispatch notes:");
  const retry = typistBrief(batch, "3.7", "pick the small one", {
    reasons: ["wrong: Tuple!", "line 3"],
    feedback: "Try Optional.",
    diff: "+def f()",
  });
  for (const text of [basic, "fresh", "wrong: Tuple!\nline 3", "Try Optional.", "+def f()"])
    expect(retry).toContain(text);
});
function fixture(extra: Record<string, unknown> = {}) {
  const root = mkdtempSync(join(tmpdir(), "shift-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, "shift.json");
  const target = JSON.parse(readFileSync(resolve("shifts/boltons.json"), "utf8"));
  writeFileSync(config, JSON.stringify({ ...target, ...extra }));
  const state = join(root, ".local", "test", "boltons"),
    out = join(root, "runs", "test");
  const run = (args: string[] = [], signal = new AbortController().signal) =>
    main(["start", "--config", config, "--shift", "test", "--local", ...args], root, signal);
  const read = (name: string) => readFileSync(join(out, name), "utf8");
  return { root, run, state, out, read };
}
it("resumes after a batch cap, repairs a torn log, then rebuilds solely from public evidence", async () => {
  const f = fixture();
  expect(await f.run(["--max-batches", "1"])).toBe(0);
  expect(f.read("ledger.md")).toContain("max_batches");
  appendFileSync(join(f.out, "events.jsonl"), '{"torn":');
  expect(await f.run()).toBe(0);
  const report = f.read("ledger.md");
  expect(report).toContain("Attempts: 7");
  expect(report).toContain("square(x: int) -&gt; float");
  expect(f.read("report.html")).toContain("square(x: int) -&gt; float");
  expect(report).toContain("Attempt limit");
  expect(f.read("events.jsonl")).toContain("torn_tail");
  expect(readdirSync(join(f.out, "certificates"))).toHaveLength(7);
  const pages = ["report.md", "report.html", "ledger.md"];
  const original = pages.map(f.read);
  expect(original[0]).toContain("2 merged pull requests");
  expect(original[1]).toContain("Reporter");
  rmSync(join(f.state, ".."), { recursive: true });
  for (const name of pages) rmSync(join(f.out, name));
  appendFileSync(join(f.out, "events.jsonl"), '{"in_progress":');
  const evidence = f.read("events.jsonl");
  expect(await main(["report", "--shift", "test"], f.root)).toBe(0);
  expect(f.read("ledger.md")).toBe(report);
  expect(pages.map(f.read)).toEqual(original);
  expect(f.read("events.jsonl")).toBe(evidence);
}, 30000);
it("shares a budget and one report across targets, skipping an invalid one and resuming in order", async () => {
  const f = fixture();
  const config = join(f.root, "shift.json");
  const base = JSON.parse(readFileSync(config, "utf8"));
  const first = base.targets[0];
  const small = join(f.root, "one.json");
  writeFileSync(
    small,
    JSON.stringify([{ name: "double", edits: ["int"], verdicts: ["certified"] }]),
  );
  writeFileSync(
    config,
    JSON.stringify({
      ...base,
      tokenBudget: 20,
      targets: [
        { ...first, recordings: small },
        { ...first, name: "broken", fork: "invalid" },
        { ...first, name: "second" },
      ],
    }),
  );
  expect(await f.run(["--max-batches", "1"])).toBe(0);
  expect(f.read("ledger.md")).toContain("max_batches");
  expect(await f.run()).toBe(0);
  const report = f.read("ledger.md");
  for (const page of ["report.md", "report.html"]) {
    expect(f.read(page)).toContain("2 merged pull requests");
    expect(f.read(page)).toContain("broken");
    expect(f.read(page)).not.toMatch(/tokens|batches/i);
  }
  for (const term of [
    "boltons",
    "broken",
    "misconfigured",
    "second",
    "token_budget",
    "Tokens used: 20",
    "Merged: 2",
  ])
    expect(report).toContain(term);
  expect(report.indexOf("boltons")).toBeLessThan(report.indexOf("second"));
  for (const name of ["boltons", "second"]) {
    const section = report.split(`## ${name}\n`)[1]?.split("\n## ")[0];
    for (const term of [
      "Input tokens: 12",
      "Cached input tokens: 4",
      "Output tokens: 2",
      "Tokens used: 10",
    ])
      expect(section).toContain(term);
  }
  const records = f
    .read("events.jsonl")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter((e) => e.step === "record");
  expect(records.map((r) => r.evidence.target)).toEqual(["boltons", "second"]);
  for (const name of ["boltons", "second"])
    expect(f.read("night-shift.log")).toContain(`[${name}]`);
  expect(records[0].batch).toBe(records[1].batch);
  expect(existsSync(join(f.state, "../second/state.sqlite"))).toBe(true);
  expect(await main(["report", "--shift", "test"], f.root)).toBe(0);
  expect(f.read("ledger.md")).toBe(report);
}, 30000);
function blindTargets(blind: number) {
  const f = fixture();
  const config = join(f.root, "shift.json");
  const settings = JSON.parse(readFileSync(config, "utf8"));
  const target = settings.targets[0];
  const slow = join(f.root, "slow.json");
  const fast = join(f.root, "fast.json");
  const answer = { name: "double", edits: ["int"], verdicts: ["certified"] };
  writeJson(slow, [{ ...answer, blind }]);
  writeJson(fast, [answer]);
  writeJson(config, {
    ...settings,
    targets: [
      { ...target, recordings: slow },
      { ...target, name: "other", recordings: fast },
    ],
  });
  return f;
}
it("does not spend the batch cap on a blind wait or exceed it on the return visit", async () => {
  const f = blindTargets(2);
  expect(await f.run(["--max-batches", "1"])).toBe(0);
  expect(f.read("ledger.md")).toContain("Shift ended: max_batches");
  expect(f.read("ledger.md")).toContain("Merged: 1");
  const effects = readJson<Record<string, string[]>>(join(f.state, "effects.json"));
  expect(effects.polls).toHaveLength(2);
  expect(effects.merges).toHaveLength(0);
}, 15000);
it.each([2, 3])(
  "skips a target with %i blind polls and comes back once to the same PR",
  async (blind) => {
    const f = blindTargets(blind);
    expect(await f.run(["--max-batches", "2"])).toBe(0);
    const events = f
      .read("events.jsonl")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const message =
      "SonarQube does not see pull requests of Wertyk/boltons. Give its GitHub App access to the repository.";
    const log = f.read("night-shift.log");
    expect(log).toContain(message);
    expect(log.indexOf(message)).toBeLessThan(log.indexOf("[other]"));
    expect(events.filter((e) => e.step === "await_gate" && e.outcome === "waiting")).toHaveLength(
      2,
    );
    expect(events.filter((e) => e.step === "record").map((e) => e.evidence.target)).toEqual(
      blind === 2 ? ["other", "boltons"] : ["other"],
    );
    const report = f.read("ledger.md");
    expect(report).toContain(`Attempts: ${blind === 2 ? 2 : 1}`);
    expect(report).toContain("Tokens used: 20");
    expect(report).toContain("Parked (need a decision): 0");
    expect(report.match(/## boltons\n/g)).toHaveLength(1);
    const store = sqliteState(f.state);
    try {
      const [saved] = await store.list();
      const state = blind === 2 ? "merged" : "planned";
      expect(saved).toMatchObject({
        state,
        pullRequest: { state: blind === 2 ? "merged" : "open", number: 1 },
      });
      expect(saved?.attempts).toHaveLength(blind === 2 ? 1 : 0);
    } finally {
      store.close();
    }
    const effects = readJson<Record<string, string[]>>(join(f.state, "effects.json"));
    for (const key of ["runs", "opens", "pushes", "closes", "reopens"])
      expect(effects[key]).toHaveLength(1);
    expect(effects.polls).toHaveLength(3);
    if (blind === 3) {
      expect(await f.run()).toBe(0);
      expect(f.read("ledger.md")).toContain("Merged: 2");
      expect(readJson(join(f.state, "effects.json"))).toMatchObject({
        opens: effects.opens,
        runs: effects.runs,
        reopens: effects.reopens,
      });
    }
  },
  30000,
);
it("ends as misconfigured after a single final visit if the only target is blind", async () => {
  const f = fixture();
  const recordings = join(f.root, "blind.json");
  const config = join(f.root, "shift.json");
  writeJson(recordings, [{ name: "double", edits: ["int"], verdicts: ["certified"], blind: 20 }]);
  writeJson(config, { ...readJson<object>(config), recordings });
  expect(await f.run()).toBe(2);
  expect(f.read("ledger.md")).toContain("Shift ended: misconfigured");
  const effects = readJson<Record<string, string[]>>(join(f.state, "effects.json"));
  expect(effects.polls).toHaveLength(3);
  expect(effects.reopens).toHaveLength(1);
  expect(effects.merges).toHaveLength(0);
}, 15000);
it("keeps private paths and credentials out of every public artifact and rebuilt report", async () => {
  const f = fixture();
  const file = join(f.root, "recordings.json");
  const config = join(f.root, "shift.json");
  const token = "secret-fork-token";
  vi.stubEnv("GITHUB_TOKEN", token);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const paths = [f.root, process.cwd(), process.env.HOME ?? "", token];
  const message = paths.map((p) => `${p}/private.py`).join(" ");
  writeFileSync(
    file,
    JSON.stringify([
      { name: "first", error: message },
      { name: "second", edits: ["int"], verdicts: ["needs_human"], reason: message },
    ]),
  );
  writeFileSync(
    config,
    JSON.stringify({ ...JSON.parse(readFileSync(config, "utf8")), recordings: file }),
  );
  expect(await f.run()).toBe(0);
  expect(await main(["report", "--shift", "test"], f.root)).toBe(0);
  for (const name of readdirSync(f.out, { recursive: true, encoding: "utf8" })) {
    if (name === "certificates") continue;
    const content = f.read(name);
    if (name === "report.md" || name === "report.html") {
      expect(content).toContain("examples/first.py");
      expect(content).toContain("examples/second.py");
      expect(content).not.toContain("private.py");
    } else expect(content).toContain("private.py");
    for (const p of paths.filter(Boolean)) expect(content).not.toContain(p);
  }
}, 15000);
it("requires a plan, reports all misconfigured targets without creating unsafe directories and rejects changed resumes", async () => {
  const f = fixture({ targets: [] });
  await expect(f.run()).rejects.toThrow("targets");
  const path = join(f.root, "shift.json");
  const base = JSON.parse(readFileSync(resolve("shifts/boltons.json"), "utf8"));
  writeFileSync(
    path,
    JSON.stringify({
      ...base,
      targets: [null, { name: "../other" }, { ...base.targets[0], name: "shift.lock" }],
    }),
  );
  expect(await f.run()).toBe(2);
  expect(f.read("ledger.md")).toContain("misconfigured");
  writeFileSync(path, JSON.stringify(base));
  await expect(f.run()).rejects.toThrow("configuration changed");
});
it("diagnoses unreadable and malformed configurations before work begins", async () => {
  const f = fixture();
  const config = join(f.root, "shift.json");
  writeFileSync(config, "{");
  await expect(f.run()).rejects.toThrow("shift configuration");
  rmSync(config);
  await expect(f.run()).rejects.toThrow("shift configuration");
});
it("rejects unsafe ids, unknown commands and conflicting locks", async () => {
  const f = fixture();
  await expect(main(["report", "--shift", ".."], f.root)).rejects.toThrow();
  await expect(main(["bogus", "--shift", "id"], f.root)).rejects.toThrow("Expected start");
  const release = acquireLock(join(f.state, ".."));
  try {
    await expect(f.run()).rejects.toThrow(/locked/);
  } finally {
    release();
  }
  expect(existsSync(join(f.state, "repo"))).toBe(false);
});
it("grows pauses up to fifteen minutes regardless of a provider's suggestion", () => {
  expect([pauseMs(1), pauseMs(2), pauseMs(3, 30000), pauseMs(55), pauseMs(1, 3600000)]).toEqual([
    5000, 10000, 30000, 900000, 900000,
  ]);
});
it.each(["expired", "denied", "invalid"])(
  "reports preflight result %s without creating a checkout",
  async (scenario) => {
    const f = fixture({ targets: [{ name: "missing" }] });
    vi.stubEnv("GITHUB_TOKEN", "sentinel");
    const preflight = vi.spyOn(probes, "preflight").mockImplementation(async (config) => {
      if (scenario === "expired") throw new ShiftEnded();
      if (scenario === "denied") throw new Misconfiguration("denied");
      return config;
    });
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No network"));
    onTestFinished(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    });
    const status = await main(["start", "--config", "shift.json", "--shift", "test"], f.root);
    expect(status).toBe(scenario === "expired" ? 0 : 2);
    expect(preflight).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
    expect(f.read("ledger.md")).toContain(scenario === "expired" ? "shift_end" : "misconfigured");
    expect(f.read("report.md")).toContain(scenario === "expired" ? "Time was up" : "Setup failed");
  },
);
it("checks arguments, credential and time boundaries before doing any live work", async () => {
  const f = fixture();
  for (const args of [
    ["--hours", "0"],
    ["--max-batches", "1.5"],
  ])
    await expect(f.run(args)).rejects.toThrow();
  await expect(main(["report", "--shift", "missing"], f.root)).rejects.toThrow("Unknown shift");
  vi.stubEnv("GITHUB_TOKEN", undefined);
  try {
    await expect(main(["start", "--config", "shift.json"], f.root)).rejects.toThrow("GITHUB_TOKEN");
  } finally {
    vi.unstubAllEnvs();
  }
  expect(await f.run(["--hours", "0.000000001"])).toBe(0);
  expect(f.read("ledger.md")).toContain("shift_end");
});
it("respects a token budget between batches", async () => {
  const f = fixture({ tokenBudget: 1 });
  expect(await f.run()).toBe(0);
  expect(f.read("ledger.md")).toContain("token_budget");
  expect(f.read("ledger.md")).toContain("Merged: 1");
}, 15000);
it("drains a running step, resumes its checkpoint and ends after five unexpected errors", async () => {
  const f = fixture();
  const control = new AbortController();
  const timer = setInterval(() => {
    if (existsSync(join(f.state, "checkpoint.json"))) control.abort();
  }, 5);
  try {
    expect(await f.run([], control.signal)).toBe(0);
  } finally {
    clearInterval(timer);
  }
  expect(f.read("ledger.md")).toContain("interrupted");
  const gate = join(f.state, "answers.json");
  const answers = JSON.parse(readFileSync(gate, "utf8"));
  for (const answer of answers) answer.error = "recording missing";
  writeFileSync(gate, JSON.stringify(answers));
  expect(await f.run()).toBe(0);
  expect(f.read("ledger.md")).not.toContain("unexpected_errors");
  expect(f.read("report.md")).toMatch(/second try.*failed/i);
  const five = fixture({ recordings: join(f.root, "five.json") });
  writeFileSync(
    join(f.root, "five.json"),
    JSON.stringify([
      ...answers,
      { ...answers[0], name: "fifth" },
      { ...answers[0], name: "sixth" },
    ]),
  );
  expect(await five.run()).toBe(1);
  expect(five.read("ledger.md")).toContain("unexpected_errors");
  expect(five.read("ledger.md")).toContain("Parked (need a decision): 0");
  expect(five.read("ledger.md")).toContain("Parked (crew error): 5");
  expect(five.read("ledger.md")).toContain("recording missing");
  for (const page of ["report.md", "report.html"]) {
    expect(five.read(page)).toContain("No decisions waiting.");
    expect(five.read(page)).toContain("It can be tried again.");
    expect(five.read(page)).not.toContain("recording missing");
  }
}, 30000);
