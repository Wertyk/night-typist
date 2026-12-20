import type { GateResult } from "@night-typist/domain";
import { splitIssues } from "@night-typist/domain";
import type { BatchStore, Journal, QualityGate, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type AwaitGateDeps = {
  readonly store: BatchStore;
  readonly qualityGate: QualityGate;
  readonly journal: Journal;
};

export type AwaitGateValue = {
  readonly batch: StoredBatch;
  readonly gate: GateResult;
};

export async function awaitGate(
  deps: AwaitGateDeps,
  batchId: string,
  timeoutMs: number,
): Promise<Result<AwaitGateValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  if (batch.state !== "published") {
    return failure("illegal_transition", `AwaitGate needs a published batch, not ${batch.state}`);
  }
  const attempt = batch.attempts.at(-1);
  if (!attempt?.headSha) return failure("missing_attempt", `Batch ${batchId} has no head commit`);
  const pullRequest = batch.pullRequest;
  if (!pullRequest) return failure("missing_pull_request", `Batch ${batchId} has no pull request`);

  const baseline = await deps.qualityGate.baselineIssues(batch.file);
  const check = await deps.qualityGate.gate(pullRequest, attempt.headSha, timeoutMs);
  const split = splitIssues(check.issues, baseline);
  const gate: GateResult = {
    status: check.status,
    headSha: attempt.headSha,
    oldIssues: split.oldIssues,
    newIssues: split.newIssues,
  };

  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: attempt.number,
    step: "await_gate",
    outcome: check.status,
    evidence: {
      headSha: attempt.headSha,
      pullRequest: pullRequest.url,
      newIssues: String(gate.newIssues.length),
    },
  });

  return success({ batch, gate });
}
