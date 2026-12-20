export type SurveyFunction = {
  readonly qualname: string;
  readonly line: number;
  readonly annotated: boolean;
  readonly complexity: number;
};

export type SurveyFile = {
  readonly path: string;
  readonly contentHash: string;
  readonly functions: readonly SurveyFunction[];
  readonly readsAnnotations: boolean;
};

export type Survey = { readonly sha: string; readonly files: readonly SurveyFile[] };

export type Batch = {
  readonly batchId: string;
  readonly file: string;
  readonly functions: readonly SurveyFunction[];
};

export type BatchPlan = {
  readonly batches: readonly Batch[];
  readonly parked: readonly { readonly file: string; readonly reason: "reads_annotations" }[];
};

type PlanResult =
  | { readonly ok: true; readonly value: BatchPlan }
  | {
      readonly ok: false;
      readonly error: "invalid_max_functions" | "invalid_hash" | "duplicate_batch_id";
    };

function owner(fn: SurveyFunction) {
  return fn.qualname.substring(0, fn.qualname.lastIndexOf("."));
}

function methodGroups(file: SurveyFile) {
  const groups: SurveyFunction[][] = [];
  const untyped = file.functions.filter((fn) => !fn.annotated).sort((a, b) => a.line - b.line);
  for (const fn of untyped) {
    const group = groups.at(-1);
    const first = group?.[0];
    if (group && first && owner(fn) && owner(first) === owner(fn)) group.push(fn);
    else groups.push([fn]);
  }
  return groups;
}

// Keep contiguous methods together when the whole group fits in one batch.
function chunks(file: SurveyFile, limit: number) {
  const batches: SurveyFunction[][] = [];
  let current: SurveyFunction[] = [];
  for (const group of methodGroups(file)) {
    if (current.length + group.length > limit) current = [];
    for (const fn of group) {
      if (current.length === limit) current = [];
      if (!current.length) batches.push(current);
      current.push(fn);
    }
  }
  return batches;
}

function moduleName(path: string) {
  const filename = path.slice(path.lastIndexOf("/") + 1);
  return filename.replace(/\.py$/, "").replace(/\W+/g, "-").replace(/^-|-$/g, "") || "module";
}

export function planBatches(
  survey: Survey,
  options: { readonly maxFunctions: number; readonly hash: (text: string) => string },
): PlanResult {
  const { maxFunctions, hash } = options;
  if (!Number.isInteger(maxFunctions) || maxFunctions < 1 || maxFunctions > 5)
    return { ok: false, error: "invalid_max_functions" };
  const batches: Batch[] = [];
  const parked: BatchPlan["parked"][number][] = [];
  const ids = new Set<string>();
  for (const file of survey.files) {
    if (file.readsAnnotations) {
      parked.push({ file: file.path, reason: "reads_annotations" });
      continue;
    }
    for (const functions of chunks(file, maxFunctions)) {
      const names = functions.map((fn) => fn.qualname);
      const suffix = hash(JSON.stringify([file.path, names, file.contentHash])).slice(0, 8);
      if (!/^[0-9a-f]{8}$/.test(suffix)) return { ok: false, error: "invalid_hash" };
      const batchId = `${moduleName(file.path)}-${suffix}`;
      if (ids.has(batchId)) return { ok: false, error: "duplicate_batch_id" };
      ids.add(batchId);
      batches.push({ batchId, file: file.path, functions });
    }
  }
  return { ok: true, value: { batches, parked } };
}
