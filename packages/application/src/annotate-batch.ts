import type { Batch } from "@night-typist/domain";
import type { BatchStore, CodeTypist, Journal, StoredBatch, Workbench, Worktree } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type AnnotateBatchDeps = {
  readonly store: BatchStore;
  readonly workbench: Workbench;
  readonly typist: CodeTypist;
  readonly journal: Journal;
};

export type AnnotateBatchValue = {
  readonly batch: StoredBatch;
  /** Present when the file changed and the Witness must now decide. */
  readonly worktree: Worktree | null;
  readonly headSha: string | null;
  readonly changed: boolean;
};

export async function annotateBatch(
  deps: AnnotateBatchDeps,
  batchId: string,
  brief: string,
): Promise<Result<AnnotateBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  if (batch.state !== "claimed") {
    return failure("illegal_transition", `Annotate needs a claimed batch, not ${batch.state}`);
  }
  const attempt = batch.attempts.at(-1);
  if (!attempt) return failure("missing_attempt", `Batch ${batchId} has no attempt`);

  const asBatch: Batch = { batchId: batch.batchId, file: batch.file, functions: batch.functions };
  const worktree = await deps.workbench.create(attempt.baseSha, asBatch);

  const typed = await deps.typist.run(brief, worktree);
  if (typed.kind === "incomplete") await deps.typist.stop(worktree);

  const commit = await deps.workbench.commit(worktree, batch.file);
  let outcome: "annotated" | "rejected";
  let updated: StoredBatch;
  let headSha: string | null = null;
  let keepWorktree: Worktree | null = null;

  if (commit.changed) {
    await deps.workbench.diffSummary(worktree, batch.file);
    outcome = "annotated";
    headSha = commit.headSha;
    keepWorktree = worktree;
    updated = {
      ...batch,
      state: "annotated",
      attempts: batch.attempts
        .slice(0, -1)
        .concat([{ ...attempt, headSha: commit.headSha, reason: null }]),
    };
  } else {
    // Nothing changed: a failed attempt regardless of the Typist's own status.
    outcome = "rejected";
    const reason = typed.message || "Typist changed nothing";
    updated = {
      ...batch,
      state: "rejected",
      attempts: batch.attempts.slice(0, -1).concat([{ ...attempt, reason }]),
    };
    await deps.workbench.cleanup(worktree);
  }

  await deps.store.save(updated);
  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: attempt.number,
    step: "annotate",
    outcome,
    evidence: headSha ? { headSha } : {},
  });

  return success({
    batch: updated,
    worktree: keepWorktree,
    headSha,
    changed: outcome === "annotated",
  });
}
