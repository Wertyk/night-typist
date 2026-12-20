import type { Survey } from "@night-typist/domain";
import { describe, expect, it } from "vitest";
import {
  annotateBatch,
  assessAnnotation,
  awaitGate,
  buildReport,
  claimBatch,
  judgeBatch,
  mergeBatch,
  parkBatch,
  planShift,
  publishBatch,
  refreshPlan,
  witnessBatch,
} from "../src/index.ts";
import { fakeCrew, SHA } from "./fakes/index.ts";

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
  return fakeCrew(survey());
}

async function planOneBatch(d: ReturnType<typeof deps>) {
  const plan = await planShift(d, { shiftId: "shift-1", maxFunctions: 5 });
  expect(plan.ok).toBe(true);
  const batches = await d.store.list();
  expect(batches).toHaveLength(1);
  const first = batches[0];
  if (!first) throw new Error("no batch planned");
  return { batchId: first.batchId, attempt: 1 };
}

describe("refreshing dispatcher facts", () => {
  it.each(["missing", "reader", "stale", "partial"])(
    "handles %s surveys without asking the dispatcher to act on stale data",
    async (kind) => {
      const d = deps();
      const { batchId } = await planOneBatch(d);
      const original = await d.store.load(batchId);
      const file = survey().files[0];
      if (!original || !file) throw new Error();
      const other = { qualname: "g", line: 2, complexity: 4, annotated: false };
      d.store.seed({ ...original, functions: [...original.functions, other] });
      d.store.seed({ ...original, batchId: "missing", file: "gone.py" });
      const files =
        kind === "missing"
          ? []
          : [
              {
                ...file,
                readsAnnotations: kind === "reader",
                functions: [
                  { ...other, line: 18 },
                  ...file.functions.map((f) => ({ ...f, annotated: true })),
                ],
              },
            ];
      const refreshed = await refreshPlan(
        { ...d, surveyor: { survey: async () => ({ sha: SHA(1), files }) } },
        kind === "stale" ? SHA(0) : SHA(1),
        batchId,
      );
      if (kind === "stale")
        expect(refreshed).toMatchObject({ ok: false, error: { code: "wrong_commit" } });
      else if (kind === "partial")
        expect(refreshed).toMatchObject({
          value: [{ batchId, readsAnnotations: false, functions: [{ qualname: "g", line: 18 }] }],
        });
      else
        expect(await d.store.load(batchId)).toMatchObject({
          state: "parked",
          note: kind === "reader" ? "reads_annotations" : "function_missing",
        });
    },
  );
});
describe("a full batch", () => {
  it("can park a dispatch or claim error before any attempt without making up a claim", async () => {
    const d = deps();
    const ref = { ...(await planOneBatch(d)), attempt: 0 };
    const parked = await parkBatch(d, ref, "unable to claim");
    expect(parked).toMatchObject({
      value: { batch: { state: "parked", attempts: [], note: "unable to claim" } },
    });
    expect(await parkBatch(d, ref, "lost receipt")).toEqual(parked);
  });
  it("publishes only complete certificates and never approves a merge at preflight", async () => {
    const d = deps();
    const ref = await planOneBatch(d);
    await claimBatch(d, ref);
    expect(await assessAnnotation(d, ref)).toMatchObject({ ok: false });
    await annotateBatch(d, ref, "type f");
    await witnessBatch(d, ref);
    expect(await assessAnnotation(d, ref)).toEqual({ ok: true, value: { kind: "publish" } });
    const b = await d.store.load(ref.batchId);
    const attempt = b?.attempts[0];
    if (!b || !attempt?.certificate) throw new Error("missing attempt");
    await d.store.save({
      ...b,
      attempts: [{ ...attempt, certificate: { ...attempt.certificate, checks: [] } }],
    });
    expect(await assessAnnotation(d, ref)).toMatchObject({ value: { kind: "human" } });
  });
  it("passes at the first attempt and merges", async () => {
    const d = deps();
    const ref = await planOneBatch(d);

    const claim = await claimBatch(d, ref);
    expect(claim.ok).toBe(true);
    expect(claim.ok && claim.value.attempt.number).toBe(1);

    const annotated = await annotateBatch(d, ref, "add hints");
    expect(annotated.ok).toBe(true);
    if (!annotated.ok || !annotated.value.worktree) return;
    expect(annotated.value.changed).toBe(true);

    const witnessed = await witnessBatch(d, ref);
    expect(witnessed.ok).toBe(true);
    expect(witnessed.ok && witnessed.value.certificate.verdict).toBe("certified");

    const published = await publishBatch(d, ref);
    expect(published.ok).toBe(true);
    expect(published.ok && published.value.batch.state).toBe("published");

    const gated = await awaitGate(d, ref, 1_000);
    expect(gated.ok).toBe(true);
    if (!gated.ok) return;

    const judged = await judgeBatch(d, ref);
    expect(judged.ok).toBe(true);
    expect(judged.ok && judged.value.decision.kind).toBe("merge");

    const merged = await mergeBatch(d, ref);
    expect(merged.ok).toBe(true);
    expect(merged.ok && merged.value.batch.state).toBe("merged");

    const report = await buildReport(d);
    expect(report.merged).toHaveLength(1);
    expect(report.numbers.merged).toBe(1);
  });

  it("needs feedback and then passes on the second attempt", async () => {
    const d = deps();
    d.witness.verdict = "rejected";
    const ref = await planOneBatch(d);

    await claimBatch(d, ref);
    const firstAnnotate = await annotateBatch(d, ref, "add hints");
    if (!firstAnnotate.ok || !firstAnnotate.value.worktree) return;
    const firstWitness = await witnessBatch(d, ref);
    expect(firstWitness.ok && firstWitness.value.certificate.verdict).toBe("rejected");

    const judged = await judgeBatch(d, ref);
    expect(judged.ok && judged.value.decision.kind).toBe("retry");

    // The retry re-claims the same batch as a new attempt and passes this time.
    d.witness.verdict = "certified";
    const retry = { ...ref, attempt: 2 };
    const reclaim = await claimBatch(d, retry);
    expect(reclaim.ok && reclaim.value.attempt.number).toBe(2);

    const secondAnnotate = await annotateBatch(d, retry, "fix the hint");
    expect(secondAnnotate.ok && secondAnnotate.value.changed).toBe(true);
    if (!secondAnnotate.ok || !secondAnnotate.value.worktree) return;
    const secondWitness = await witnessBatch(d, retry);
    expect(secondWitness.ok && secondWitness.value.certificate.verdict).toBe("certified");

    const published = await publishBatch(d, retry);
    expect(published.ok && published.value.batch.state).toBe("published");

    const gated = await awaitGate(d, retry, 1_000);
    expect(gated.ok).toBe(true);
    expect(await judgeBatch(d, retry)).toMatchObject({ value: { decision: { kind: "merge" } } });
    const merged = await mergeBatch(d, retry);
    expect(merged.ok && merged.value.batch.state).toBe("merged");
  });

  it("ends with a human when the witness needs one", async () => {
    const d = deps();
    d.witness.verdict = "needs_human";
    const ref = await planOneBatch(d);

    await claimBatch(d, ref);
    const annotated = await annotateBatch(d, ref, "add hints");
    if (!annotated.ok || !annotated.value.worktree) return;
    const witnessed = await witnessBatch(d, ref);
    expect(witnessed.ok && witnessed.value.certificate.verdict).toBe("needs_human");

    const judged = await judgeBatch(d, ref);
    expect(judged.ok && judged.value.decision.kind).toBe("human");
    const reason =
      judged.ok && judged.value.decision.kind === "human" ? judged.value.decision.reason : "";

    const parked = await parkBatch(d, ref, reason);
    expect(parked.ok && parked.value.batch.state).toBe("parked");

    const report = await buildReport(d);
    expect(report.needsDecision).toHaveLength(1);
    expect(report.merged).toHaveLength(0);
  });
});
