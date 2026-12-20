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
