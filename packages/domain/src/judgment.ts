import type { Certificate, GateResult } from "./evidence.ts";

export const MAX_ATTEMPTS = 3;
export type Decision =
  | { readonly kind: "merge" }
  | { readonly kind: "retry"; readonly reasons: readonly string[] }
  | { readonly kind: "human"; readonly reason: string };

export function retryOrHuman(reasons: readonly string[], attempt: number): Decision {
  return attempt < MAX_ATTEMPTS
    ? { kind: "retry", reasons }
    : { kind: "human", reason: `Attempt limit reached: ${reasons.join("; ")}` };
}

const requiredChecks = [
  "scope",
  "syntax",
  "same_program",
  "comments",
  "tests",
  "mypy",
  "runtime_evidence",
];

export function checksPassed(certificate: Certificate) {
  const missing = new Set(requiredChecks);
  // Older schema-v1 certificates predate the import matrix and its check.
  if (certificate.importedVersions !== undefined || certificate.staticOnlyVersions !== undefined)
    missing.add("imports");
  for (const check of certificate.checks) {
    if (check.status !== "passed" || !missing.delete(check.name)) return false;
  }
  return missing.size === 0;
}

export function mayMerge(certificate: Certificate, gate: GateResult): boolean {
  return (
    certificate.verdict === "certified" &&
    checksPassed(certificate) &&
    gate.status === "passed" &&
    gate.newIssues.length === 0 &&
    certificate.headSha === gate.headSha
  );
}

export function judge(
  certificate: Certificate,
  gate: GateResult | null,
  attempt: number,
): Decision {
  const reasons = certificate.reasons.map((reason) => reason.message);
  if (certificate.verdict === "needs_human")
    return { kind: "human", reason: reasons.join("; ") || "Witness needs a human" };
  if (certificate.verdict === "rejected")
    return retryOrHuman(reasons.length ? reasons : ["Witness rejected the change"], attempt);
  if (!checksPassed(certificate)) return { kind: "human", reason: "Incomplete Witness checks" };
  if (gate?.headSha !== certificate.headSha)
    return { kind: "human", reason: "No gate for the certified commit" };
  if (gate.status === "timeout") return { kind: "human", reason: "Quality gate timed out" };
  if (gate.newIssues.length)
    return retryOrHuman(
      [
        ...gate.newIssues.map((issue) => `${issue.rule} in ${issue.file}: ${issue.message}`),
        ...(gate.feedback ?? []),
      ],
      attempt,
    );
  if (gate.status !== "failed") return { kind: "merge" };
  if (gate.oldIssues.length)
    return { kind: "human", reason: "Quality gate failed on old debt only" };
  return retryOrHuman(gate.feedback?.length ? gate.feedback : ["Quality gate failed"], attempt);
}
