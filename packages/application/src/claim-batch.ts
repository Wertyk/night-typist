import { transition } from "@night-typist/domain";
import type { AttemptRecord, BatchStore, Forge, Journal, StoredBatch } from "./ports.ts";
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
  batchId: string,
): Promise<Result<ClaimBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  const claimed = transition(batch.state, "claimed");
  if (!claimed.ok) {
    return failure("illegal_transition", `Cannot claim a batch in state ${batch.state}`);
  }

  const baseSha = await deps.forge.headOfBaseBranch();
  const attempt: AttemptRecord = {
    number: batch.attempts.length + 1,
    baseSha,
    headSha: null,
    certificate: null,
    reason: null,
  };
  const updated: StoredBatch = {
    ...batch,
    state: "claimed",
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
