import type { Survey } from "@night-typist/domain";
import { describe, expect, it } from "vitest";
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
import {
  FakeBatchStore,
  FakeForge,
  FakeJournal,
  FakeLedger,
  FakeQualityGate,
  FakeSurveyor,
  FakeTypist,
  FakeWitness,
  FakeWorkbench,
  FixedClock,
  SHA,
  Sha256Hasher,
} from "./fakes/index.ts";

function survey(): Survey {
  return {
    sha: SHA(0),
    files: [
      {
        path: "lib/thing.py",
        contentHash: "abc",
        readsAnnotations: false,
        functions: [{ qualname: "f", line: 4, annotated: false, complexity: 3 }],
      },
    ],
  };
}

function deps() {
  const store = new FakeBatchStore();
  const forge = new FakeForge();
  const ledger = new FakeLedger();
  const journal = new FakeJournal();
  const workbench = new FakeWorkbench();
  const typist = new FakeTypist();
  const witness = new FakeWitness();
  const qualityGate = new FakeQualityGate();
  return {
    store,
    forge,
    ledger,
    journal,
    workbench,
    typist,
    witness,
    qualityGate,
    surveyor: new FakeSurveyor(survey()),
    clock: new FixedClock("2024-01-01T00:00:00Z"),
    hasher: new Sha256Hasher(),
  };
}

async function planOneBatch(d: ReturnType<typeof deps>): Promise<string> {
  const plan = await planShift(d, { shiftId: "shift-1", maxFunctions: 5 });
  expect(plan.ok).toBe(true);
  const batches = await d.store.list();
  expect(batches.length).toBe(1);
  const first = batches[0];
  if (!first) throw new Error("no batch planned");
  return first.batchId;
}

describe("a full batch", () => {
  it("passes at the first attempt and merges", async () => {
    const d = deps();
    const batchId = await planOneBatch(d);

    const claim = await claimBatch(d, batchId);
    expect(claim.ok).toBe(true);
    expect(claim.ok && claim.value.attempt.number).toBe(1);

    const annotated = await annotateBatch(d, batchId, "add hints");
    expect(annotated.ok).toBe(true);
    if (!annotated.ok || !annotated.value.worktree) return;
    expect(annotated.value.changed).toBe(true);

    const witnessed = await witnessBatch(d, batchId, annotated.value.worktree);
    expect(witnessed.ok).toBe(true);
    expect(witnessed.ok && witnessed.value.certificate.verdict).toBe("certified");

    const published = await publishBatch(d, batchId);
    expect(published.ok).toBe(true);
    expect(published.ok && published.value.batch.state).toBe("published");

    const gated = await awaitGate(d, batchId, 1_000);
    expect(gated.ok).toBe(true);
    if (!gated.ok) return;

    const judged = await judgeBatch(d, batchId, gated.value.gate);
    expect(judged.ok).toBe(true);
    expect(judged.ok && judged.value.decision.kind).toBe("merge");

    const merged = await mergeBatch(d, batchId, gated.value.gate);
    expect(merged.ok).toBe(true);
    expect(merged.ok && merged.value.batch.state).toBe("merged");

    const report = await buildReport(d);
    expect(report.merged.length).toBe(1);
    expect(report.numbers.merged).toBe(1);
  });

  it("needs feedback and then passes on the second attempt", async () => {
    const d = deps();
    d.witness.verdict = "rejected";
    const batchId = await planOneBatch(d);

    await claimBatch(d, batchId);
    const firstAnnotate = await annotateBatch(d, batchId, "add hints");
    if (!firstAnnotate.ok || !firstAnnotate.value.worktree) return;
    const firstWitness = await witnessBatch(d, batchId, firstAnnotate.value.worktree);
    expect(firstWitness.ok && firstWitness.value.certificate.verdict).toBe("rejected");

    const judged = await judgeBatch(d, batchId, null);
    expect(judged.ok && judged.value.decision.kind).toBe("retry");

    // The retry re-claims the same batch as a new attempt and passes this time.
    d.witness.verdict = "certified";
    const reclaim = await claimBatch(d, batchId);
    expect(reclaim.ok && reclaim.value.attempt.number).toBe(2);

    const secondAnnotate = await annotateBatch(d, batchId, "fix the hint");
    expect(secondAnnotate.ok && secondAnnotate.value.changed).toBe(true);
    if (!secondAnnotate.ok || !secondAnnotate.value.worktree) return;
    const secondWitness = await witnessBatch(d, batchId, secondAnnotate.value.worktree);
    expect(secondWitness.ok && secondWitness.value.certificate.verdict).toBe("certified");

    const published = await publishBatch(d, batchId);
    expect(published.ok && published.value.batch.state).toBe("published");

    const gated = await awaitGate(d, batchId, 1_000);
    if (!gated.ok) return;
    const merged = await mergeBatch(d, batchId, gated.value.gate);
    expect(merged.ok && merged.value.batch.state).toBe("merged");
  });

  it("ends with a human when the witness needs one", async () => {
    const d = deps();
    d.witness.verdict = "needs_human";
    const batchId = await planOneBatch(d);

    await claimBatch(d, batchId);
    const annotated = await annotateBatch(d, batchId, "add hints");
    if (!annotated.ok || !annotated.value.worktree) return;
    const witnessed = await witnessBatch(d, batchId, annotated.value.worktree);
    expect(witnessed.ok && witnessed.value.certificate.verdict).toBe("needs_human");

    const judged = await judgeBatch(d, batchId, null);
    expect(judged.ok && judged.value.decision.kind).toBe("human");
    const reason =
      judged.ok && judged.value.decision.kind === "human" ? judged.value.decision.reason : "";

    const parked = await parkBatch(d, batchId, reason);
    expect(parked.ok && parked.value.batch.state).toBe("parked");

    const report = await buildReport(d);
    expect(report.needsDecision.length).toBe(1);
    expect(report.merged.length).toBe(0);
  });
});
