import type { AttemptRecord, AttemptRef, BatchStore, Journal, StoredBatch } from "./ports.ts";
import { failure, type Result, success } from "./result.ts";

type StepDeps = { readonly store: BatchStore; readonly journal: Journal };
type Current = { readonly batch: StoredBatch; readonly attempt: AttemptRecord };

export function illegal(ref: AttemptRef) {
  return failure("illegal_transition", `Step not due for ${ref.batchId} attempt ${ref.attempt}`);
}

/** Never inspect a prior attempt's receipts once a later attempt exists. */
export async function current(store: BatchStore, ref: AttemptRef): Promise<Result<Current>> {
  const batch = await store.load(ref.batchId);
  if (!batch) return failure("unknown_batch", `No batch ${ref.batchId}`);
  const attempt = batch.attempts.at(-1);
  if (!attempt || attempt.number !== ref.attempt) return illegal(ref);
  return success({ batch, attempt });
}

export async function saveStep(
  deps: StepDeps,
  batch: StoredBatch,
  attempt: AttemptRecord,
  step: string,
  outcome: string,
  evidence: Readonly<Record<string, string>>,
): Promise<StoredBatch> {
  const updated = { ...batch, attempts: [...batch.attempts.slice(0, -1), attempt] };
  // The result and state must be durable together before emitting the journal event.
  await deps.store.save(updated);
  await deps.journal.append({
    type: "batch",
    batch: batch.batchId,
    attempt: attempt.number,
    step,
    outcome,
    evidence,
  });
  return updated;
}

export async function replay<T>(
  journal: Journal,
  ref: AttemptRef,
  step: string,
  value: T,
): Promise<Result<T>> {
  await journal.append({
    type: "replayed",
    batch: ref.batchId,
    attempt: ref.attempt,
    step,
    outcome: "replayed",
    evidence: {},
  });
  return success(value);
}
