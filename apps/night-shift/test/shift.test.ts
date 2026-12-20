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
import { scriptedModel } from "@future-agi/omega-core/testing";
import { acquireLock } from "@night-typist/adapters";
import { expect, it, onTestFinished, vi } from "vitest";
import { pauseMs } from "../src/actions.ts";
import { dispatch, review } from "../src/agents.ts";
import { main } from "../src/cli.ts";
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
  ])
    expect(basic).toContain(term);
  const retry = typistBrief(batch, "3.7", "pick the small one", {
    reasons: ["wrong: Tuple!", "line 3"],
    feedback: "Try Optional.",
    diff: "+def f()",
  });
  for (const text of [basic, "fresh", "wrong: Tuple!\nline 3", "Try Optional.", "+def f()"])
    expect(retry).toContain(text);
});
it("allows two agent attempts, rejects non-offered ids, and has no approval tool", async () => {
  const invalid = {
    toolCalls: [
      { id: "bad", name: "pick_batch", arguments: { batchId: "not-offered", brief: "wrong" } },
    ],
  };
  const model = scriptedModel({ id: "mistakes", turns: [invalid, "done", "no tool"] });
  const picked = await dispatch([{ ...batch, hasTests: true, issues: [] }], model);
  expect(picked).toMatchObject({ batchId: batch.batchId, fallback: true });
  expect(model.calls).toBe(3);
  expect(JSON.stringify(model.requests[0]?.messages)).toContain("complexity");
  const no = scriptedModel({ id: "no", turns: ["approve", "approve"] });
  expect(await review(["reason A", "reason B"], "-old", no)).toEqual({
    feedback: "reason A\nreason B",
    fallback: true,
  });
  expect(no.requests[0]?.tools.map((t) => t.name)).toEqual(["send_back", "ask_human"]);
  const human = scriptedModel({
    id: "human",
    turns: [
      "oops",
      { toolCalls: [{ id: "q", name: "ask_human", arguments: { question: "Which type?" } }] },
      "ok",
    ],
  });
  expect(await review(["ambiguous"], "+new", human)).toMatchObject({ question: "Which type?" });
});
function fixture(extra: Record<string, unknown> = {}) {
  const root = mkdtempSync(join(tmpdir(), "shift-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, "shift.json");
  const target = JSON.parse(readFileSync(resolve("shifts/boltons.json"), "utf8"));
  writeFileSync(config, JSON.stringify({ ...target, ...extra }));
  const state = join(root, ".local", "test"),
    out = join(root, "runs", "test");
  const run = (args: string[] = [], signal = new AbortController().signal) =>
    main(["start", "--config", config, "--shift", "test", "--local", ...args], root, signal);
  const read = (name: string) => readFileSync(join(out, name), "utf8");
  return { root, run, state, out, read };
}
it("resumes after a batch cap, repairs a torn log, then rebuilds solely from public evidence", async () => {
  const f = fixture();
  expect(await f.run(["--max-batches", "1"])).toBe(0);
  expect(f.read("report.md")).toContain("max_batches");
  appendFileSync(join(f.out, "events.jsonl"), '{"torn":');
  expect(await f.run()).toBe(0);
  const report = f.read("report.md");
  expect(report).toContain("Attempts: 7");
  expect(report).toContain("Attempt limit");
  expect(f.read("events.jsonl")).toContain("torn_tail");
  expect(readdirSync(join(f.out, "certificates"))).toHaveLength(7);
  rmSync(f.state, { recursive: true });
  rmSync(join(f.out, "report.md"));
  appendFileSync(join(f.out, "events.jsonl"), '{"in_progress":');
  const evidence = f.read("events.jsonl");
  expect(await main(["report", "--shift", "test"], f.root)).toBe(0);
  expect(f.read("report.md")).toBe(report);
  expect(f.read("events.jsonl")).toBe(evidence);
}, 30000);
it("rejects unsafe ids, unknown commands and conflicting locks", async () => {
  const f = fixture();
  await expect(main(["report", "--shift", ".."], f.root)).rejects.toThrow();
  await expect(main(["bogus", "--shift", "id"], f.root)).rejects.toThrow("Expected start");
  const release = acquireLock(f.state);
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
  expect(f.read("report.md")).toContain("shift_end");
});
it("respects a token budget between batches", async () => {
  const f = fixture({ tokenBudget: 1 });
  expect(await f.run()).toBe(0);
  expect(f.read("report.md")).toContain("token_budget");
  expect(f.read("report.md")).toContain("Merged: 1");
}, 15000);
it("drains a running step, resumes its checkpoint and ends after three unexpected errors", async () => {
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
  expect(f.read("report.md")).toContain("interrupted");
  const gate = join(f.state, "answers.json");
  const answers = JSON.parse(readFileSync(gate, "utf8"));
  for (const answer of answers) answer.error = "recording missing";
  writeFileSync(gate, JSON.stringify(answers));
  expect(await f.run()).toBe(1);
  expect(f.read("report.md")).toContain("unexpected_errors");
  expect(f.read("report.md")).toContain("recording missing");
}, 30000);
