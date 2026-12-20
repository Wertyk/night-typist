import { MAX_ATTEMPTS, transition } from "@night-typist/domain";
import { illegal, replay } from "./batch-step.ts";
import type {
  AttemptRecord,
  AttemptRef,
  BatchStore,
  Forge,
  Journal,
  StoredBatch,
} from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type ClaimBatchDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly journal: Journal;
};

export type ClaimBatchValue = {
  readonly batch: StoredBatch;
  readonly attempt: AttemptRecord;
};

export async function claimBatch(
  deps: ClaimBatchDeps,
  ref: AttemptRef,
): Promise<Result<ClaimBatchValue>> {
  const { batchId } = ref;
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  const last = batch.attempts.at(-1);
  if (last?.number === ref.attempt)
    return replay(deps.journal, ref, "claim", { batch, attempt: last });
  if (ref.attempt !== (last?.number ?? 0) + 1 || ref.attempt > MAX_ATTEMPTS) return illegal(ref);
  if (!transition(batch.state, "claimed").ok) return illegal(ref);
  if (last ? batch.decision?.kind !== "retry" : batch.state !== "planned") return illegal(ref);

  const baseSha = await deps.forge.headOfBaseBranch();
  const attempt: AttemptRecord = {
    number: ref.attempt,
    tokensUsed: 0,
    baseSha,
    headSha: null,
    certificate: null,
    reason: null,
  };
  const updated: StoredBatch = {
    ...batch,
    state: "claimed",
    decision: null,
    attempts: [...batch.attempts, attempt],
  };
  await deps.store.save(updated);
  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: attempt.number,
    step: "claim",
    outcome: "claimed",
    evidence: { baseSha },
  });

  return success({ batch: updated, attempt });
}
