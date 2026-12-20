import type { GateResult } from "@night-typist/domain";
import { effectKey, mayMerge, transition } from "@night-typist/domain";
import { onceOnly } from "./once-only.ts";
import type { BatchStore, EffectLedger, Forge, Journal, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type MergeBatchDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly ledger: EffectLedger;
  readonly journal: Journal;
};

export type MergeBatchValue = {
  readonly batch: StoredBatch;
  readonly receipt: string;
};

export async function mergeBatch(
  deps: MergeBatchDeps,
  batchId: string,
  gate: GateResult,
): Promise<Result<MergeBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  const mergeable = transition(batch.state, "merged");
  if (!mergeable.ok) {
    return failure("illegal_transition", `Merge needs a published batch, not ${batch.state}`);
  }
  const attempt = batch.attempts.at(-1);
  const pullRequest = batch.pullRequest;
  if (!attempt?.certificate || !pullRequest) {
    return failure("missing_evidence", `Batch ${batchId} has no certificate or pull request`);
  }

  // The last guard runs again right before merging, whatever was decided earlier.
  if (!mayMerge(attempt.certificate, gate)) {
    return failure("not_mergeable", `Batch ${batchId} is not safe to merge`);
  }

  const headSha = attempt.headSha;
  if (!headSha) return failure("missing_attempt", `Batch ${batchId} has no head commit`);

  const keyResult = effectKey({ batchId, sha: headSha, action: "merge" });
  if (!keyResult.ok) return failure(keyResult.error.code, keyResult.error.message);

  const run = onceOnly(deps.ledger);
  const merged = await run(keyResult.value, {
    lookup: async () => {
      const found = await deps.forge.findPullRequest(`nt/${batchId}`);
      return found?.state === "merged"
        ? { kind: "happened", receipt: "already merged" }
        : { kind: "not_happened" };
    },
    act: async () => deps.forge.merge(pullRequest, headSha),
  });
  if (!merged.ok) return merged;

  const done: StoredBatch = { ...batch, state: "merged" };
  await deps.store.save(done);
  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: attempt.number,
    step: "merge",
    outcome: "merged",
    evidence: { pullRequest: pullRequest.url, headSha },
  });

  return success({ batch: done, receipt: merged.value.receipt });
}
