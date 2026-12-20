export type Certificate = {
  readonly schemaVersion: number;
  readonly verdict: "certified" | "rejected" | "needs_human";
  readonly file: string;
  readonly headSha: string;
  readonly baseSha: string;
  readonly astSha256: string;
  readonly fileSha256: string;
  readonly minPython: string;
  readonly importedVersions?: readonly string[];
  readonly staticOnlyVersions?: readonly string[];
  readonly anyCount: number;
  readonly newPlaces?: readonly string[];
  readonly newAnyPlaces?: readonly string[];
  readonly tools: Readonly<Record<string, string>>;
  readonly reasons: readonly {
    readonly code: string;
    readonly message: string;
    readonly line: number | null;
    readonly function: string | null;
  }[];
  readonly functions: readonly {
    readonly qualname: string;
    readonly line: number;
    readonly annotated: boolean;
    readonly witnessed: boolean;
    readonly anyPlaces?: readonly string[];
  }[];
  readonly checks: readonly {
    readonly name: string;
    readonly status: "passed" | "failed" | "skipped";
  }[];
};

export type Issue = {
  readonly rule: string;
  readonly file: string;
  readonly message: string;
  readonly line?: number;
};

export type GateResult = {
  readonly status: "passed" | "failed" | "timeout";
  readonly headSha: string;
  readonly feedback?: readonly string[];
  readonly oldIssues: readonly Issue[];
  readonly newIssues: readonly Issue[];
};

function signature({ rule, file, message }: Issue) {
  return JSON.stringify([rule, file, message]);
}

export function splitIssues(
  prIssues: readonly Issue[],
  baselineIssues: readonly Issue[],
): Pick<GateResult, "oldIssues" | "newIssues"> {
  const baseline = new Map<string, number>();
  for (const issue of baselineIssues) {
    const key = signature(issue);
    baseline.set(key, (baseline.get(key) ?? 0) + 1);
  }
  const newIssues: Issue[] = [];
  const oldIssues: Issue[] = [];
  for (const issue of prIssues) {
    const key = signature(issue);
    const remaining = baseline.get(key) ?? 0;
    if (remaining > 0) {
      oldIssues.push(issue);
      baseline.set(key, remaining - 1);
    } else newIssues.push(issue);
  }
  return { newIssues, oldIssues };
}
