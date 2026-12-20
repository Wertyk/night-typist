import { planBatches, type Survey } from "@night-typist/domain";
import type { BatchStore, Clock, Hasher, Journal, StoredBatch, Surveyor } from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type PlanShiftDeps = {
  readonly surveyor: Surveyor;
  readonly store: BatchStore;
  readonly journal: Journal;
  readonly clock: Clock;
  readonly hasher: Hasher;
};

type FileFacts = Survey["files"][number];

function refreshed(batch: StoredBatch, file: FileFacts | undefined): StoredBatch {
  const current = batch.functions.map((fn) =>
    file?.functions.find((f) => f.qualname === fn.qualname),
  );
  if (!file || file.readsAnnotations || current.some((fn) => !fn)) {
    const note = file?.readsAnnotations ? "reads_annotations" : "function_missing";
    return { ...batch, state: "parked", note };
  }
  const functions = current.flatMap((f) => (f && !f.annotated ? [f] : []));
  if (!functions.length)
    return { ...batch, state: "already_done", note: "Already annotated on base" };
  return { ...batch, functions };
}

// Keep stable plan ids, but never offer an already annotated signature or stale line.
export async function refreshPlan(
  deps: Pick<PlanShiftDeps, "store" | "surveyor">,
  sha: string,
  active: string,
) {
  const survey = await deps.surveyor.survey();
  if (survey.sha !== sha) return failure("wrong_commit", "Survey is not for the current base");
  const planned = (await deps.store.list()).filter((b) => b.state === "planned").slice(0, 4);
  const available: (StoredBatch & Pick<FileFacts, "readsAnnotations">)[] = [];
  for (const batch of planned) {
    const file = survey.files.find((f) => f.path === batch.file);
    const updated = refreshed(batch, file);
    if (updated.state === "planned" || batch.batchId === active) await deps.store.save(updated);
    if (file && updated.state === "planned")
      available.push({ ...updated, readsAnnotations: file.readsAnnotations });
  }
  return success(available);
}
export type PlanShiftOptions = {
  readonly shiftId: string;
  readonly maxFunctions: number;
};

export type PlanShiftValue = {
  readonly shiftId: string;
  readonly planned: number;
  readonly parked: number;
};

export function openingCounts(survey: Survey) {
  const functions = survey.files.flatMap((file) => file.functions);
  return { before: functions.filter((fn) => fn.annotated).length, total: functions.length };
}

export async function planShift(
  deps: PlanShiftDeps,
  options: PlanShiftOptions,
): Promise<Result<PlanShiftValue>> {
  const { shiftId } = options;
  const prior = await deps.store.loadPlan(shiftId);
  if (prior) {
    await deps.journal.append({
      type: "replayed",
      batch: null,
      attempt: null,
      step: "plan_shift",
      outcome: "replayed",
      evidence: { shiftId },
    });
    return success({ shiftId, planned: prior.planned, parked: prior.parked });
  }
  const survey = await deps.surveyor.survey();
  const plan = planBatches(survey, { maxFunctions: options.maxFunctions, hash: deps.hasher.hash });
  if (!plan.ok) {
    return failure(`plan_${plan.error}`, `Planning failed: ${plan.error}`);
  }

  const stored: StoredBatch[] = plan.value.batches.map((batch) => ({
    batchId: batch.batchId,
    file: batch.file,
    functions: batch.functions,
    state: "planned",
    attempts: [],
    pullRequest: null,
    decision: null,
    note: null,
  }));

  const functionsByFile = new Map(survey.files.map((file) => [file.path, file.functions]));
  for (const parked of plan.value.parked) {
    stored.push({
      batchId: `parked-${deps.hasher.hash(parked.file).slice(0, 8)}`,
      file: parked.file,
      functions: functionsByFile.get(parked.file) ?? [],
      state: "parked",
      attempts: [],
      pullRequest: null,
      decision: null,
      note: parked.reason,
    });
  }

  const startedAt = deps.clock.now();
  const planned = plan.value.batches.length;
  const parked = plan.value.parked.length;
  const opening = openingCounts(survey);
  await deps.store.savePlan(
    { id: shiftId, startedAt, planned, parked, survey: opening, baseSha: survey.sha },
    stored,
  );
  await deps.journal.append({
    type: "shift",
    batch: null,
    attempt: null,
    step: "plan_shift",
    outcome: "planned",
    evidence: {
      shiftId,
      planned: String(planned),
      parked: String(parked),
      at: startedAt,
      baseSha: survey.sha,
      before: String(opening.before),
      total: String(opening.total),
    },
  });

  return success({ shiftId, planned, parked });
}
