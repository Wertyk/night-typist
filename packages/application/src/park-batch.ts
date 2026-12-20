import { transition } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import type { MergeBatchDeps } from "./merge-batch.ts";
import { recoverMerge } from "./merge-evidence.ts";
import type { AttemptRef, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { success } from "./result.ts";

export type ParkBatchDeps = MergeBatchDeps;

export type ParkBatchValue = {
  readonly batch: StoredBatch;
};

export async function parkBatch(
  deps: ParkBatchDeps,
  ref: AttemptRef,
  reason: string,
  retryAtEnd = false,
): Promise<Result<ParkBatchValue>> {
  const park = (batch: StoredBatch): StoredBatch => ({
    ...batch,
    state: "parked",
    note: reason,
    ...(retryAtEnd ? { retryFrom: batch.state } : {}),
  });
  // A dispatch or base lookup failure can predate the first claim.
  if (ref.attempt === 0) {
    const batch = await deps.store.load(ref.batchId);
    if (!batch || batch.attempts.length) return illegal(ref);
    if (batch.state === "parked") return replay(deps.journal, ref, "park", { batch });
    if (batch.state !== "planned") return illegal(ref);
    const parked = park(batch);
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
  if (batch.pullRequest || batch.state === "certified") {
    const found = await deps.forge.findPullRequest(`nt/${ref.batchId}`);
    if (
      found?.state === "merged" &&
      (!batch.pullRequest || found.number === batch.pullRequest.number)
    ) {
      return success({ batch: await recoverMerge(deps, batch, attempt, found) });
    }
  }
  const parked = await saveStep(
    deps,
    park(batch),
    { ...attempt, parkReason: reason },
    "park",
    "parked",
    { reason },
  );

  return success({ batch: parked });
}
