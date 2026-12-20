import { checksPassed, type Decision, judge, retryOrHuman } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import type { AttemptRef, BatchStore, Journal, StoredBatch } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type JudgeBatchDeps = {
  readonly store: BatchStore;
  readonly journal: Journal;
};

export type JudgeBatchValue = {
  readonly batch: StoredBatch;
  readonly decision: Decision;
};

/** A successful preflight authorizes publication only, never a merge. */
export async function assessAnnotation(
  deps: JudgeBatchDeps,
  ref: AttemptRef,
): Promise<Result<Decision | { kind: "publish" }>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { certificate, headSha, baseSha } = loaded.value.attempt;
  if (certificate?.verdict === "certified") {
    if (
      certificate.headSha !== headSha ||
      certificate.baseSha !== baseSha ||
      certificate.file !== loaded.value.batch.file
    )
      return success({ kind: "human", reason: "Certificate does not match the attempt" });
    if (!checksPassed(certificate))
      return success({ kind: "human", reason: "Incomplete Witness checks" });
    return success({ kind: "publish" });
  }
  const judged = await judgeBatch(deps, ref);
  return judged.ok ? success(judged.value.decision) : judged;
}

export async function judgeBatch(
  deps: JudgeBatchDeps,
  ref: AttemptRef,
): Promise<Result<JudgeBatchValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.decision)
    return replay(deps.journal, ref, "judge", { batch, decision: attempt.decision });
  if (batch.state !== "rejected" && !(batch.state === "published" && attempt.gate))
    return illegal(ref);

  let decision: Decision;
  if (attempt.certificate) {
    decision = judge(attempt.certificate, attempt.gate ?? null, attempt.number);
  } else if (batch.state === "rejected" && !attempt.headSha && attempt.reason) {
    decision = retryOrHuman([attempt.reason], attempt.number);
  } else {
    return failure("missing_certificate", `Batch ${ref.batchId} has no certificate`);
  }
  const updated = await saveStep(
    deps,
    { ...batch, decision },
    { ...attempt, decision },
    "judge",
    decision.kind,
    { reason: describeReason(decision) },
  );

  return success({ batch: updated, decision });
}

function describeReason(decision: Decision): string {
  if (decision.kind === "retry") return decision.reasons.join("; ");
  if (decision.kind === "human") return decision.reason;
  return "";
}
