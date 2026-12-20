import type { Decision, GateResult } from "@night-typist/domain";
import { judge } from "@night-typist/domain";
import type { BatchStore, Journal, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type JudgeBatchDeps = {
  readonly store: BatchStore;
  readonly journal: Journal;
};

export type JudgeBatchValue = {
  readonly batch: StoredBatch;
  readonly decision: Decision;
};

const JUDGEABLE = new Set(["rejected", "published"]);

export async function judgeBatch(
  deps: JudgeBatchDeps,
  batchId: string,
  gate: GateResult | null,
): Promise<Result<JudgeBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  if (!JUDGEABLE.has(batch.state)) {
    return failure(
      "illegal_transition",
      `Judge needs a rejected or published batch, not ${batch.state}`,
    );
  }
  const attempt = batch.attempts.at(-1);
  if (!attempt?.certificate) {
    return failure("missing_certificate", `Batch ${batchId} has no certificate`);
  }

  const decision = judge(attempt.certificate, gate, attempt.number);
  const updated: StoredBatch = { ...batch, decision };
  await deps.store.save(updated);
  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: attempt.number,
    step: "judge",
    outcome: decision.kind,
    evidence: { reason: describeReason(decision) },
  });

  return success({ batch: updated, decision });
}

function describeReason(decision: Decision): string {
  if (decision.kind === "retry") return decision.reasons.join("; ");
  if (decision.kind === "human") return decision.reason;
  return "";
}
