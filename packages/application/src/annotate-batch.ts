import { current, illegal, replay, saveStep } from "./batch-step.ts";
import type {
  Annotation,
  AttemptRecord,
  AttemptRef,
  BatchStore,
  CodeTypist,
  Journal,
  StoredBatch,
  Workbench,
  Worktree,
} from "./ports.ts";
import { type Result, success } from "./result.ts";
import { addSpend } from "./tokens.ts";

export type AnnotateBatchDeps = {
  readonly store: BatchStore;
  readonly workbench: Workbench;
  readonly typist: CodeTypist;
  readonly journal: Journal;
};

export type AnnotateBatchValue = Annotation & {
  readonly batch: StoredBatch;
  readonly worktree: Worktree | null;
  readonly headSha: string | null;
  readonly changed: boolean;
  readonly tokensUsed: number;
};

function result(
  batch: StoredBatch,
  attempt: AttemptRecord,
  annotation: Annotation,
): AnnotateBatchValue {
  const value = { batch, headSha: attempt.headSha, tokensUsed: attempt.tokensUsed };
  return annotation.kind === "annotated"
    ? { ...value, ...annotation, changed: true }
    : { ...value, ...annotation, worktree: null, changed: false };
}

/** After a pause, pass the returned nextRun as run. A lost checkpoint replays the pause instead. */
export async function annotateBatch(
  deps: AnnotateBatchDeps,
  ref: AttemptRef & { readonly run?: number },
  brief: string,
): Promise<Result<AnnotateBatchValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  const { annotation } = attempt;
  const run = ref.run ?? 1;
  const nextRun = annotation?.kind === "unavailable" ? annotation.nextRun : 1;
  if (annotation && (annotation.kind !== "unavailable" || run === nextRun - 1)) {
    return replay(deps.journal, ref, "annotate", result(batch, attempt, annotation));
  }
  if (batch.state !== "claimed" || run !== nextRun) return illegal(ref);

  const updated = await typeFile(deps, batch, attempt, brief, run);
  const state = updated.annotation.kind === "unavailable" ? "claimed" : updated.annotation.kind;
  const saved = await saveStep(
    deps,
    { ...batch, state },
    updated,
    "annotate",
    updated.annotation.kind,
    updated.headSha ? { headSha: updated.headSha } : {},
  );
  return success(result(saved, updated, updated.annotation));
}

async function typeFile(
  deps: AnnotateBatchDeps,
  batch: StoredBatch,
  attempt: AttemptRecord,
  brief: string,
  run: number,
): Promise<AttemptRecord & { readonly annotation: Annotation }> {
  const { workbench, typist } = deps;
  const { batchId, file, functions } = batch;
  const previous = await workbench.findAttempt({ batchId, attempt: attempt.number });
  if (previous?.commit) {
    return {
      ...attempt,
      annotation: { kind: "annotated", worktree: previous.worktree },
      headSha: previous.commit.headSha,
      tokensUsed: previous.commit.tokensUsed,
      ...(previous.commit.usage ? { usage: previous.commit.usage } : {}),
      ...(previous.commit.omissions ? { omissions: previous.commit.omissions } : {}),
      ...(previous.commit.anyReasons && { anyReasons: previous.commit.anyReasons }),
    };
  }
  if (previous) {
    await typist.stop(previous.worktree);
    await workbench.cleanup(previous.worktree);
  }
  const worktree = await workbench.create(
    attempt.baseSha,
    { batchId, file, functions },
    attempt.number,
  );
  const typed = await typist.run(brief, worktree, file);
  const spend = addSpend(attempt, typed);
  if (typed.kind !== "complete") await typist.stop(worktree);
  if (typed.kind === "unavailable") {
    await workbench.cleanup(worktree);
    const annotation: Annotation = { kind: "unavailable", nextRun: run + 1 };
    return {
      ...attempt,
      ...spend,
      annotation:
        typed.retryAfterMs === undefined
          ? annotation
          : { ...annotation, retryAfterMs: typed.retryAfterMs },
    };
  }

  // Only the file change, not the Typist's status, is evidence of success.
  const commit = await workbench.commit(
    worktree,
    file,
    spend.tokensUsed,
    typed.omissions,
    spend.usage,
    typed.anyReasons,
  );
  if (commit.changed)
    return {
      ...attempt,
      ...spend,
      headSha: commit.headSha,
      ...(typed.omissions ? { omissions: typed.omissions } : {}),
      ...(typed.anyReasons && { anyReasons: typed.anyReasons }),
      annotation: { kind: "annotated", worktree },
    };
  await workbench.cleanup(worktree);
  return {
    ...attempt,
    ...spend,
    reason: typed.message || "Typist changed nothing",
    annotation: { kind: "rejected" },
  };
}
