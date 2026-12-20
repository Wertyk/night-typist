import { type GateResult, splitIssues } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import type { AttemptRef, BatchStore, Forge, Journal, QualityGate, StoredBatch } from "./ports.ts";
import { withPullRequest } from "./pull-request.ts";
import { failure, type Result, success } from "./result.ts";

export type AwaitGateDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly qualityGate: QualityGate;
  readonly journal: Journal;
};

export type AwaitGateValue = {
  readonly batch: StoredBatch;
  readonly gate: GateResult | null;
};

export async function awaitGate(
  deps: AwaitGateDeps,
  ref: AttemptRef,
  timeoutMs: number,
): Promise<Result<AwaitGateValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.gate !== undefined)
    return replay(deps.journal, ref, "await_gate", { batch, gate: attempt.gate });
  const { headSha } = attempt;
  if (batch.state !== "published" || !headSha) return illegal(ref);
  if (!batch.pullRequest)
    return failure("missing_pull_request", `Batch ${ref.batchId} has no pull request`);
  const pr = await deps.forge.findPullRequest(`nt/${ref.batchId}`);
  if (pr?.number !== batch.pullRequest.number)
    return failure("cannot_lookup", "Cannot confirm pull request");
  if (pr.state !== "open") {
    const updated = withPullRequest(batch, pr);
    const saved = await saveStep(
      deps,
      updated,
      { ...attempt, gate: null },
      "await_gate",
      updated.state,
      { pullRequest: pr.url, headSha: pr.headSha },
    );
    return success({ batch: saved, gate: null });
  }
  if (pr.headSha !== headSha) return failure("wrong_commit", "Pull request head changed");
  const baseline = await deps.qualityGate.baselineIssues(batch.file);
  const check = await deps.qualityGate.gate(pr, headSha, timeoutMs);
  const gate: GateResult = {
    status: check.status,
    headSha,
    ...splitIssues(check.issues, baseline),
  };
  const saved = await saveStep(deps, batch, { ...attempt, gate }, "await_gate", gate.status, {
    headSha,
    pullRequest: pr.url,
    newIssues: String(gate.newIssues.length),
  });
  return success({ batch: saved, gate });
}
