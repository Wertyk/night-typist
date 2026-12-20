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

  for (const batch of stored) await deps.store.save(batch);
  await deps.journal.append({
    type: "shift",
    batch: null,
    attempt: null,
    step: "plan_shift",
    outcome: "planned",
    evidence: {
      shiftId: options.shiftId,
      planned: String(plan.value.batches.length),
      parked: String(plan.value.parked.length),
      at: deps.clock.now(),
    },
  });

  return success({
    shiftId: options.shiftId,
    planned: plan.value.batches.length,
    parked: plan.value.parked.length,
  });
}
