import { type Certificate, checksPassed, type GateResult, type Issue } from "@night-typist/domain";
import { hints } from "./hints.ts";
import type { AttemptRecord, StoredBatch } from "./ports.ts";

export const advice = {
  debt: "SonarQube stopped these changes for issues that were already there. Accept the old issues and merge, or fix them first.",
  new: "SonarQube found new issues. Correct the change and run the checks again, or close the pull request.",
  reader:
    "This code reads annotations at run time. Review the effect by hand or leave it unchanged.",
  check:
    "The checks could not approve the hints. Correct them and rerun the checks, or leave them out.",
  gate: "SonarQube did not clear the change. Check the analysis and retry, or close the pull request.",
  closed: "The pull request was closed. Reopen it for review or leave it closed.",
  setup: "A library was unavailable. Fix its setup and retry, or leave it out.",
  review: "The crew needs a decision. Review the file by hand or leave it unchanged.",
};
export type Cause = keyof typeof advice;
export type Finding = {
  kind: "rejected" | "gate" | "timeout" | "new" | "unchanged" | "human" | "retry";
  message: string;
  head: string | null;
  check: string;
  pick: string | null;
  priority: number;
  outcome: string;
};
export type Blocker = {
  name: string | null;
  complexity: number | null;
  message: string;
  complex: boolean;
};
export type Row = {
  batchId: string;
  targets: string[];
  blockers: Blocker[];
  tries: number;
  retried?: string;
  library: string;
  file: string;
  pr: { number: number; url: string; state?: string } | null;
  head: string | null;
  certificate: string | null;
  gate: string | null;
  merged: boolean;
  waiting: boolean;
  cause: Cause | null;
  reason: string;
  findings: Finding[];
  typed: number;
  seen: number;
  names: string[];
  unseen: string[];
  omitted: string[];
  any: number | null;
  unknown: number;
};
function cause(batch: StoredBatch, attempt?: AttemptRecord): Cause | null {
  if (batch.pendingGate) return "gate";
  if (batch.state !== "parked") return null;
  if (batch.note === "reads_annotations") return "reader";
  if (batch.note === "pull_request_closed") return "closed";
  const gate = attempt?.gate;
  if (gate?.newIssues.length) return "new";
  if (gate?.oldIssues.length && gate.status === "failed") return "debt";
  if (gate) return "gate";
  if (attempt?.certificate || batch.note === "witness_error") return "check";
  return "review";
}
function outcome(batch: StoredBatch, attempt: AttemptRecord) {
  if (batch.state === "parked") return "Left for review.";
  if (batch.state !== "merged") return "Not merged yet.";
  const final = batch.attempts.at(-1);
  if (!final || final.number === attempt.number) return "Merged.";
  return final.number === 2
    ? "Revised and merged on the second try."
    : `Revised and merged on try ${final.number}.`;
}
function witnessFinding(c: Certificate) {
  const reason = c.reasons.find((r) => r.code === "hint_contradicted") ?? c.reasons[0];
  const message = reason?.message ?? "The change did not pass the checks.";
  const detail =
    reason?.function && !message.includes(reason.function)
      ? `${reason.function}: ${message}`
      : message;
  const human = c.verdict === "needs_human";
  const priority = reason?.code === "hint_contradicted" ? 3 : 1;
  return {
    kind: human ? "human" : "rejected",
    check: "Witness",
    message: detail,
    priority: human || !reason ? 0 : priority,
  } as const;
}
function gateFinding(gate: GateResult) {
  const issues = gate.newIssues.length ? gate.newIssues : gate.oldIssues;
  const message = issues.map((i) => `${i.rule}: ${i.message}`).join("; ");
  if (gate.status === "timeout")
    return { kind: "timeout", message: "The analysis timed out.", priority: 0 } as const;
  if (gate.status === "failed")
    return {
      kind: "gate",
      message: message || "The quality check failed.",
      priority: gate.newIssues.length ? 2 : 0,
    } as const;
  if (gate.newIssues.length) return { kind: "new", message, priority: 2 } as const;
  return null;
}
function problem(a: AttemptRecord) {
  if (a.certificate && a.certificate.verdict !== "certified") return witnessFinding(a.certificate);
  const gate = a.gate && gateFinding(a.gate);
  if (gate) return { ...gate, check: "SonarQube" };
  if (a.annotation?.kind === "rejected")
    return {
      kind: "unchanged",
      check: "No change",
      message: a.reason ?? "No edits made.",
      priority: 0,
    } as const;
  if (a.decision?.kind === "retry")
    return {
      kind: "retry",
      check: "Sent back",
      message: a.decision.reasons.join("; "),
      priority: 0,
    } as const;
  return null;
}
function findings(
  library: string,
  b: StoredBatch,
  signatures: ReadonlyMap<string, string>,
): Finding[] {
  return b.attempts.flatMap((a) => {
    const issue = problem(a);
    if (!issue) return [];
    const pick = issue.priority ? `${library}/${b.batchId}/${a.number}` : null;
    const signature = signatures.get(`${b.batchId}:${a.number}`);
    const message = signature ? `${signature} — ${issue.message}` : issue.message;
    return [
      { ...issue, message, head: a.certificate?.headSha ?? null, pick, outcome: outcome(b, a) },
    ];
  });
}
function proof(batch: StoredBatch, a: AttemptRecord | undefined) {
  const c = a?.certificate;
  if (!c || !a || c.verdict !== "certified" || !checksPassed(c)) return null;
  if (c.file !== batch.file || c.headSha !== a.headSha || c.baseSha !== a.baseSha) return null;
  return c;
}
// SonarQube reports lines in the proposed file. Imports can shift every definition
// relative to the plan. Never substitute the survey's different complexity metric.
function blocker(issue: Issue, cert: Certificate | null, file: string): Blocker {
  const complex = issue.rule.split(":").at(-1) === "S3776";
  const score = /complexity\s+from\s+(\d+)\b/i.exec(issue.message)?.[1];
  const fn = issue.file === file && cert?.functions.find((f) => f.line === issue.line);
  return {
    name: fn ? fn.qualname : null,
    complex,
    complexity: complex && score ? Number(score) : null,
    message: issue.message,
  };
}
function blockers(
  decision: Cause | null,
  attempt: AttemptRecord | undefined,
  cert: Certificate | null,
  file: string,
) {
  const gate = attempt?.gate;
  if (!gate || (decision !== "new" && decision !== "debt") || gate.headSha !== attempt.headSha)
    return [];
  const issues = decision === "new" ? gate.newIssues : gate.oldIssues;
  return issues.map((issue) => blocker(issue, cert, file));
}
function retriedFunction(batch: StoredBatch) {
  const counts = new Map<string, number>();
  for (const a of batch.attempts.slice(0, -1)) {
    const names = new Set(a.certificate?.reasons.map((r) => r.function));
    for (const name of names) if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
export function evidenceRow(
  library: string,
  b: StoredBatch,
  signatures: ReadonlyMap<string, string>,
): Row {
  const last = b.pendingGate ?? b.attempts.at(-1);
  const pr = b.pullRequest;
  const merged = b.state === "merged";
  const head = pr?.headSha ?? last?.headSha ?? null;
  const a = b.pendingGate ?? b.attempts.findLast((item) => item.headSha === head);
  const cert = proof(b, a);
  const summary = cert && a ? hints(b, a, cert) : null;
  const names = merged ? (summary?.typed ?? []) : [];
  const unseen = names.filter(
    (name) => !cert?.functions.find((f) => f.qualname === name)?.witnessed,
  );
  const decision = cause(b, last);
  const retried = retriedFunction(b);
  return {
    batchId: b.batchId,
    tries: b.attempts.length,
    ...(retried ? { retried } : {}),
    targets: summary?.typed ?? b.functions.filter((fn) => !fn.annotated).map((fn) => fn.qualname),
    blockers: blockers(decision, a, cert, b.file),
    library,
    file: b.file,
    pr: pr ? { number: pr.number, url: pr.url, state: pr.state } : null,
    head,
    certificate: cert?.headSha ?? null,
    gate: a?.gate?.status ?? null,
    merged,
    waiting: !!decision || (pr?.state === "open" && !merged),
    cause: decision,
    reason: b.note ?? "",
    findings: findings(library, b, signatures),
    typed: names.length,
    seen: names.length - unseen.length,
    names,
    unseen,
    omitted: summary?.omitted ?? [],
    any: merged && cert ? cert.anyCount : null,
    unknown: 0,
  };
}
