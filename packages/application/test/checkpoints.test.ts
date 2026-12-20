import { describe, expect, it, vi } from "vitest";
import {
  annotateBatch,
  awaitGate,
  buildReport,
  claimBatch,
  judgeBatch,
  mergeBatch,
  parkBatch,
  planShift,
  publishBatch,
  witnessBatch,
} from "../src/index.ts";
import { fakeCrew, SHA } from "./fakes/index.ts";

const file = {
  path: "lib/thing.py",
  contentHash: "abc",
  readsAnnotations: false,
  functions: [{ qualname: "f", line: 4, annotated: false, complexity: 3 }],
};
const survey = {
  sha: SHA(0),
  files: [file, { ...file, path: "reader.py", readsAnnotations: true }],
};
const options = { shiftId: "night", maxFunctions: 5 };
it("a late plan replay uses the original counts without surveying or resetting progress", async () => {
  const d = fakeCrew(survey);
  const planned = await planShift(d, options);
  const batch = (await d.store.list())[0];
  if (!batch) throw new Error("missing batch");
  await claimBatch(d, { batchId: batch.batchId, attempt: 1 });
  const surveyAgain = vi.spyOn(d.surveyor, "survey");
  expect(await planShift(d, options)).toEqual(planned);
  expect(surveyAgain).not.toHaveBeenCalled();
  expect((await d.store.load(batch.batchId))?.state).toBe("claimed");
});

const crash = new Error("lost checkpoint");
type Crew = ReturnType<typeof fakeCrew>;

// Throw *after* the write has become visible, just before the caller gets control back.
function interrupt(d: Crew, after: number) {
  let writes = 0;
  function write<Args extends unknown[]>(save: (...args: Args) => Promise<void>) {
    return async (...args: Args) => {
      await save(...args);
      if (++writes === after) throw crash;
    };
  }
  d.store.savePlan = write(d.store.savePlan.bind(d.store));
  d.store.save = write(d.store.save.bind(d.store));
  d.journal.append = write(d.journal.append.bind(d.journal));
  d.ledger.recordIntent = write(d.ledger.recordIntent.bind(d.ledger));
  d.ledger.recordOutcome = write(d.ledger.recordOutcome.bind(d.ledger));
  return () => writes;
}

function observe(d: Crew) {
  const spies = [
    vi.spyOn(d.surveyor, "survey"),
    vi.spyOn(d.forge, "headOfBaseBranch"),
    vi.spyOn(d.witness, "certify"),
    vi.spyOn(d.qualityGate, "gate"),
    vi.spyOn(d.forge, "push"),
    vi.spyOn(d.forge, "openPullRequest"),
    vi.spyOn(d.forge, "merge"),
  ];
  return () => ({
    calls: spies.map((spy) => spy.mock.calls),
    created: d.workbench.created,
    runs: d.typist.runs,
    commits: d.workbench.commits,
    cleaned: d.workbench.cleaned,
    branches: d.forge.branches,
    prs: d.forge.prs,
    merged: d.forge.merged,
  });
}

type Scenario = "merge" | "park" | "base moved" | "no change" | "pause";
async function night(scenario: Scenario, after = 0, twice = false) {
  const d = fakeCrew(survey);
  const writes = interrupt(d, after);
  const effects = observe(d);
  if (scenario === "park") d.witness.verdict = "needs_human";
  if (scenario === "no change") d.workbench.changed = false;
  if (scenario === "pause")
    d.typist.result = { kind: "unavailable", tokensUsed: 2, retryAfterMs: 500 };
  const results: unknown[] = [];
  let interrupted = false;
  async function step(name: string, run: () => Promise<unknown>) {
    let result: unknown;
    try {
      result = await run();
    } catch (error) {
      if (error !== crash) throw error;
      interrupted = true;
      result = await run();
    }
    if (name !== "build_report") expect(result, name).toMatchObject({ ok: true });
    results.push(result);
    if (!twice) return;
    const before = writes();
    expect(await run(), name).toEqual(result);
    expect(writes()).toBe(before + 1);
    expect(d.journal.events.at(-1)).toMatchObject({ step: name, type: "replayed" });
  }
  await step("plan_shift", () => planShift(d, options));
  const batch = (await d.store.list())[0];
  if (!batch) throw new Error("missing batch");
  const ref = { batchId: batch.batchId, attempt: 1 };
  await step("claim", () => claimBatch(d, ref));
  await step("annotate", () => annotateBatch(d, ref, "type f"));
  if (scenario === "pause") {
    d.typist.result = { kind: "complete", tokensUsed: 15, message: "done" };
    await step("annotate", () => annotateBatch(d, { ...ref, run: 2 }, "type f"));
  }
  if (scenario !== "no change") await step("witness", () => witnessBatch(d, ref));
  const publish = scenario !== "park" && scenario !== "no change";
  if (publish) {
    await step("publish", () => publishBatch(d, ref));
    await step("await_gate", () => awaitGate(d, ref, 1000));
  }
  await step("judge", () => judgeBatch(d, ref));
  if (scenario === "base moved") d.forge.baseHead = SHA(7);
  if (publish) await step("merge", () => mergeBatch(d, ref));
  else await step("park", () => parkBatch(d, ref, "human review"));
  await step("build_report", () => buildReport(d));
  expect(interrupted).toBe(after > 0);
  return {
    writes: writes(),
    snapshot: {
      results,
      batches: await d.store.list(),
      ledger: d.ledger.entries,
      effects: effects(),
    },
  };
}

describe.each<Scenario>(["merge", "park", "base moved", "no change", "pause"])(
  "checkpoint recovery: %s",
  (scenario) => {
    it("replays every completed step without changing the state, receipts or outside effects", async () => {
      const baseline = await night(scenario);
      expect((await night(scenario, 0, true)).snapshot).toEqual(baseline.snapshot);
    });
    it("survives a crash after each individual store, ledger and journal write", async () => {
      const baseline = await night(scenario);
      expect(baseline.writes).toBeGreaterThan(0);
      for (let after = 1; after <= baseline.writes; after++) {
        expect((await night(scenario, after)).snapshot, `write ${after}`).toEqual(
          baseline.snapshot,
        );
      }
    });
  },
);
