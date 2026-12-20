import type { BatchState, Certificate } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import type {
  AttemptRef,
  BatchStore,
  Journal,
  StoredBatch,
  WitnessBench,
  Workbench,
} from "./ports.ts";
import type { Result } from "./result.ts";
import { success } from "./result.ts";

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
  ref: AttemptRef,
): Promise<Result<WitnessBatchValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.certificate)
    return replay(deps.journal, ref, "witness", { batch, certificate: attempt.certificate });
  if (batch.state !== "annotated" || !attempt.headSha || attempt.annotation?.kind !== "annotated")
    return illegal(ref);
  const { worktree } = attempt.annotation;
  const certificate = await deps.witness.certify(worktree, batch.file, attempt.headSha);
  try {
    const updated = await saveStep(
      deps,
      { ...batch, state: nextState(certificate.verdict) },
      { ...attempt, certificate },
      "witness",
      certificate.verdict,
      { headSha: attempt.headSha, file: batch.file },
    );
    return success({ batch: updated, certificate });
  } finally {
    await deps.workbench.cleanup(worktree);
  }
}
