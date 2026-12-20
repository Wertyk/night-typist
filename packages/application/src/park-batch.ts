import { transition } from "@night-typist/domain";
import type { BatchStore, Journal, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type ParkBatchDeps = {
  readonly store: BatchStore;
  readonly journal: Journal;
};

export type ParkBatchValue = {
  readonly batch: StoredBatch;
};

export async function parkBatch(
  deps: ParkBatchDeps,
  batchId: string,
  reason: string,
): Promise<Result<ParkBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  const moved = transition(batch.state, "parked");
  if (!moved.ok) {
    return failure("illegal_transition", `Cannot park a batch in state ${batch.state}`);
  }

  const parked: StoredBatch = { ...batch, state: "parked", note: reason };
  await deps.store.save(parked);
  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: batch.attempts.at(-1)?.number ?? null,
    step: "park",
    outcome: "parked",
    evidence: { reason },
  });

  return success({ batch: parked });
}
