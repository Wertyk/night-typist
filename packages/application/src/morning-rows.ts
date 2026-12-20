import { type Certificate, checksPassed, type GateResult, type Issue } from "@night-typist/domain";
import { hints } from "./hints.ts";
import { unsafeMerge } from "./merge-evidence.ts";
import type { AttemptRecord, PullRequest, StoredBatch } from "./ports.ts";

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
  detail?: string;
  reasonCode?: string;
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
  crewError?: boolean;
  crewRetry?: boolean;
  tree?: PullRequest["tree"];
  rechecked?: boolean;
  cause: Cause | null;
  reason: string;
  findings: Finding[];
  typed: number;
  seen: number;
  names: string[];
  unseen: string[];
  omitted: string[];
  any: number | null;
  newHints?: number;
  anyPlaces?: readonly string[];
  anyReasons?: readonly string[];
  unknown: number;
};
function cause(batch: StoredBatch, attempt?: AttemptRecord): Cause | null {
  if (batch.pendingGate) return "gate";
  if (batch.state !== "parked") return null;
  if (
    batch.note === "reads_annotations" ||
    (attempt?.certificate?.verdict === "needs_human" &&
      attempt.certificate.reasons.some((r) => r.code === "runtime_reader"))
  )
    return "reader";
  if (batch.note === "pull_request_closed") return "closed";
  const gate = attempt?.gate;
  if (gate?.newIssues.length) return "new";
  if (gate?.oldIssues.length && gate.status === "failed") return "debt";
  if (gate) return "gate";
  if (attempt?.certificate || batch.note === "witness_error") return "check";
  return "review";
}
function outcome(batch: StoredBatch, attempt: AttemptRecord, proven: boolean) {
  if (batch.state === "parked") return "Left for review.";
  if (batch.state !== "merged") return "Not merged yet.";
  const final = batch.attempts.at(-1);
  if (!final || final.number === attempt.number) return "Merged.";
  if (!proven) return "A later version was merged.";
  if (
    attempt.certificate?.verdict === "rejected" &&
    final.number === 2 &&
    final.certificate?.verdict === "certified"
  )
    return "The Witness refused it; the second try was clean and was merged.";
  return final.number === 2
    ? "Revised and merged on the second try."
    : `Revised and merged on try ${final.number}.`;
}
type WitnessReason = Certificate["reasons"][number];
function witnessPriority(reason: WitnessReason) {
  if (reason.code === "hint_contradicted") return 4;
  if (reason.code === "logic_changed") return 3;
  return 1;
}
function witnessMessage(file: string, reason?: WitnessReason) {
  const path = `\`${file}\``;
  const where = reason?.function ? `\`${reason.function}\` (${path})` : path;
  switch (reason?.code) {
    case "logic_changed":
      return `One version changed code, not just hints, in ${path}.`;
    case "scope":
      return `One version went beyond the changes allowed for ${path}.`;
    case "syntax_error":
      return `Python found a syntax error in ${path}.`;
    case "comment_changed":
      return `One version changed a comment in ${path}.`;
    case "bare_annotation":
      return `A new hint without an assignment could have changed how ${path} behaves.`;
    case "name_collision":
      return `A new name in ${path} conflicted with an existing one.`;
    case "unavailable_import":
      return `A new import or type in ${path} was unavailable in the oldest supported Python version.`;
    case "missing_future_import":
      return `Python could have evaluated a new hint in ${where} at import time.`;
    case "import_failed":
      return `Python could no longer import ${path}.`;
    case "tests_failed":
      return `A test that passed before failed after the change to ${path}.`;
    case "mypy_error":
      return `mypy found a new type error in ${where}.`;
    case "runtime_reader":
      return `Code in ${path} may read its own hints at run time.`;
    case "hint_contradicted": {
      const observed = reason.message.replace(/ Correct the hint\.$/, "");
      if (observed.includes(", but the hint says ") || observed.includes("; the hint was "))
        return `A test contradicted a hint in ${path}. ${observed}`;
      return `A value seen in a test did not match a hint in ${where}.`;
    }
    default:
      return `The proposed hints in ${path} did not pass the checks.`;
  }
}
function witnessFinding(c: Certificate) {
  const reason = c.reasons.toSorted((a, b) => witnessPriority(b) - witnessPriority(a))[0];
  const human = c.verdict === "needs_human";
  return {
    kind: human ? "human" : "rejected",
    check: "Witness",
    ...(reason ? { reasonCode: reason.code } : {}),
    message: witnessMessage(c.file, reason),
    detail: c.reasons
      .map((r) =>
        r.function && !r.message.includes(r.function) ? `${r.function}: ${r.message}` : r.message,
      )
      .join("; "),
    priority: human || !reason ? 0 : witnessPriority(reason),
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
  proven: boolean,
): Finding[] {
  return b.attempts.flatMap((a) => {
    const issue = problem(a);
    if (!issue) return [];
    const pick = issue.priority ? `${library}/${b.batchId}/${a.number}` : null;
    const signature = signatures.get(`${b.batchId}:${a.number}`);
    const finding = {
      ...issue,
      head: a.certificate?.headSha ?? null,
      pick,
      outcome: outcome(b, a, proven),
    };
    if (signature) {
      if ("detail" in finding) finding.detail = `${signature} — ${finding.detail}`;
      else finding.message = `${signature} — ${finding.message}`;
    }
    return [finding];
  });
}
function proof(batch: StoredBatch, a: AttemptRecord | undefined) {
  const pr = batch.pullRequest;
  if (pr?.tree === "unverified") return null;
  if (pr?.tree === "moved")
    return typeof pr.verification === "object" && !unsafeMerge(batch) ? pr.verification : null;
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
  return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0];
}
export function hintEvidence(cert: Certificate | null, reasons: readonly string[] = []) {
  if (!cert?.newPlaces || !cert.newAnyPlaces) return { any: cert?.anyCount ?? null };
  return {
    newHints: cert.newPlaces.length,
    any: cert.newAnyPlaces.length,
    anyPlaces: cert.newAnyPlaces,
    anyReasons: reasons,
  };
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
    // SonarQube checked the proposal, not a different or still unreadable merge.
    gate: pr?.tree && pr.tree !== "certified" ? null : (a?.gate?.status ?? null),
    ...(pr?.tree ? { tree: pr.tree } : {}),
    merged,
    waiting: !!decision || (pr?.state === "open" && !merged),
    cause: decision,
    reason: b.note ?? "",
    findings: findings(library, b, signatures, !!cert),
    typed: names.length,
    seen: names.length - unseen.length,
    names,
    unseen,
    omitted: summary?.omitted ?? [],
    ...hintEvidence(merged ? cert : null, summary?.anyReasons),
    unknown: 0,
  };
}
