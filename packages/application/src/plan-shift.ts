import { planBatches } from "@night-typist/domain";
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

export type PlanShiftOptions = {
  readonly shiftId: string;
  readonly maxFunctions: number;
};

export type PlanShiftValue = {
  readonly shiftId: string;
  readonly planned: number;
  readonly parked: number;
};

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
  await deps.store.savePlan({ id: shiftId, startedAt, planned, parked }, stored);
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
    },
  });

  return success({ shiftId, planned, parked });
}
