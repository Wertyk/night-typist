import { transition } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import type { AttemptRef, BatchStore, Journal, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { success } from "./result.ts";

export type ParkBatchDeps = {
  readonly store: BatchStore;
  readonly journal: Journal;
};

export type ParkBatchValue = {
  readonly batch: StoredBatch;
};

export async function parkBatch(
  deps: ParkBatchDeps,
  ref: AttemptRef,
  reason: string,
): Promise<Result<ParkBatchValue>> {
  // A dispatch or base lookup failure can predate the first claim.
  if (ref.attempt === 0) {
    const batch = await deps.store.load(ref.batchId);
    if (!batch || batch.attempts.length) return illegal(ref);
    if (batch.state === "parked") return replay(deps.journal, ref, "park", { batch });
    if (batch.state !== "planned") return illegal(ref);
    const parked: StoredBatch = { ...batch, state: "parked", note: reason };
    await deps.store.save(parked);
    await deps.journal.append({
      type: "batch",
      batch: batch.batchId,
      attempt: null,
      step: "park",
      outcome: "parked",
      evidence: { reason },
    });
    return success({ batch: parked });
  }
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.parkReason !== undefined) return replay(deps.journal, ref, "park", { batch });
  if (!transition(batch.state, "parked").ok) return illegal(ref);
  const parked = await saveStep(
    deps,
    { ...batch, state: "parked", note: reason },
    { ...attempt, parkReason: reason },
    "park",
    "parked",
    { reason },
  );

  return success({ batch: parked });
}
