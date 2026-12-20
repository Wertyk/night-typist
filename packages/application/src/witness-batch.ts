import type { BatchState, Certificate } from "@night-typist/domain";
import type {
  BatchStore,
  Journal,
  StoredBatch,
  WitnessBench,
  Workbench,
  Worktree,
} from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type WitnessBatchDeps = {
  readonly store: BatchStore;
  readonly witness: WitnessBench;
  readonly workbench: Workbench;
  readonly journal: Journal;
};

export type WitnessBatchValue = {
  readonly batch: StoredBatch;
  readonly certificate: Certificate;
};

function nextState(verdict: Certificate["verdict"]): BatchState {
  // "rejected" and "needs_human" both mean the Witness did not certify; the verdict on the
  // stored certificate is what `judge` uses to tell a retry from a human hand-off.
  return verdict === "certified" ? "certified" : "rejected";
}

export async function witnessBatch(
  deps: WitnessBatchDeps,
  batchId: string,
  worktree: Worktree,
): Promise<Result<WitnessBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  if (batch.state !== "annotated") {
    return failure("illegal_transition", `Witness needs an annotated batch, not ${batch.state}`);
  }
  const attempt = batch.attempts.at(-1);
  if (!attempt?.headSha) return failure("missing_attempt", `Batch ${batchId} has no head commit`);

  try {
    const certificate = await deps.witness.certify(worktree, batch.file, attempt.headSha);
    const updated: StoredBatch = {
      ...batch,
      state: nextState(certificate.verdict),
      attempts: batch.attempts.slice(0, -1).concat([{ ...attempt, certificate }]),
    };
    await deps.store.save(updated);
    await deps.journal.append({
      type: "batch",
      batch: batchId,
      attempt: attempt.number,
      step: "witness",
      outcome: certificate.verdict,
      evidence: { headSha: attempt.headSha, file: batch.file },
    });
    return success({ batch: updated, certificate });
  } finally {
    await deps.workbench.cleanup(worktree);
  }
}
