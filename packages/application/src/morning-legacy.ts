import { type Certificate, checksPassed } from "@night-typist/domain";
import type { ReportData } from "./build-report.ts";
import { type Cause, type Finding, hintEvidence, type Row } from "./morning-rows.ts";
import type { JournalEvent } from "./ports.ts";

// Old public logs have the size of the request but not the requested names.
// A certificate covers the *whole file*. Never attribute all its names to this request.
export type Archive = { data?: ReportData; certificates: ReadonlyMap<string, Certificate> };
function result(e: JournalEvent, gate?: JournalEvent): Cause | null {
  if (e.outcome !== "parked") return null;
  if (e.evidence.reason?.includes("old debt")) return "debt";
  if (Number(gate?.evidence.newIssues) > 0) return "new";
  if (e.evidence.reason === "reads_annotations") return "reader";
  return "review";
}
function archivedRow(
  library: string,
  event: JournalEvent,
  events: JournalEvent[],
  archive: Archive,
): Row {
  const { headSha: head = "", file = "", pullRequest: url = "", reason = "" } = event.evidence;
  const number = Number(url.split("/").at(-1));
  const merged = event.outcome === "merged";
  const c = archive.certificates.get(head);
  const certified =
    c?.verdict === "certified" && c.headSha === head && c.file === file && checksPassed(c);
  const gate = events.findLast((e) => e.step === "await_gate" && e.batch === event.batch);
  const omitted =
    archive.data?.omitted?.filter((o) => o.evidence.commit === head).map((o) => o.text) ?? [];
  const detail = events.findLast((e) => e.batch === event.batch && e.step === "typist")?.evidence
    .detail;
  const asked = Number(detail?.match(/^(\d+) functions?/)?.[1] ?? 0);
  const typed = merged ? Math.max(0, asked - omitted.length) : 0;
  const hinted = c?.functions.filter((fn) => fn.annotated) ?? [];
  const names = hinted.length === typed ? hinted.map((fn) => fn.qualname) : [];
  const allSeen = certified && hinted.length >= typed && hinted.every((fn) => fn.witnessed);
  const unseen = names.filter((name) => !hinted.find((fn) => fn.qualname === name)?.witnessed);
  const unknown = allSeen || names.length ? 0 : typed;
  const findings: Finding[] = [];
  if (gate?.outcome === "failed")
    findings.push({
      kind: "gate",
      check: "SonarQube",
      priority: 0,
      pick: null,
      head,
      message: reason,
      outcome: merged ? "Merged." : "Left for review.",
    });
  return {
    batchId: event.batch ?? "",
    targets:
      certified && hinted.length === asked - omitted.length
        ? hinted.map((fn) => fn.qualname)
        : names,
    blockers: [],
    tries: event.attempt ?? 0,
    library,
    file,
    pr: number ? { number, url } : null,
    head,
    certificate: certified ? head : null,
    gate: gate?.outcome ?? null,
    merged,
    waiting: event.outcome === "parked",
    cause: result(event, gate),
    reason,
    findings,
    typed,
    seen: typed - unknown - unseen.length,
    names,
    unseen,
    omitted,
    ...hintEvidence(merged && certified ? c : null),
    unknown,
  };
}
export function archiveRows(library: string, events: JournalEvent[], archive: Archive) {
  const records = new Map(
    events.filter((e) => e.step === "record" && e.batch).map((e) => [e.batch, e]),
  );
  return Array.from(records.values(), (e) => archivedRow(library, e, events, archive));
}
