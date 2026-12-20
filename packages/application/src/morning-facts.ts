import { reportSnapshot } from "./build-report.ts";
import { type Archive, archiveRows } from "./morning-legacy.ts";
import { advice, type Cause, evidenceRow, type Row } from "./morning-rows.ts";
import { timeline } from "./morning-time.ts";
import type { JournalEvent, Shift, StoredBatch } from "./ports.ts";
import type { Opinion } from "./second-opinion.ts";

export type LibrarySource = {
  name: string;
  project?: string;
  error?: string;
  batches: readonly StoredBatch[];
  survey?: Shift["survey"];
  archive?: Archive;
  opinion?: Opinion;
};
function latestFiles(rows: Row[], events: JournalEvent[]) {
  // Plan order is not merge order: the Dispatcher can choose any of the offered files.
  const order = new Map<string, number>();
  for (const e of events)
    if (e.outcome === "merged" && e.evidence.headSha) order.set(e.evidence.headSha, order.size + 1);
  const files = new Map<string, Row>();
  for (const row of rows.filter((r) => r.merged && r.newHints === undefined)) {
    const previous = files.get(row.file);
    if (previous && (order.get(previous.head ?? "") ?? 0) > (order.get(row.head ?? "") ?? 0)) {
      row.any = null;
      continue;
    }
    if (previous) previous.any = null;
    files.set(row.file, row);
  }
}
// The first stop on each turn decides who needs to act. A failure recording a
// real decision doesn't undo it; the crew's second turn can reach a new one.
function recoveryHistory(events: JournalEvent[]) {
  const delayed = new Set<string>();
  const stops = new Map<string, string>();
  const retried = new Set<string>();
  for (const e of events) {
    const id = e.batch ?? e.evidence.batch;
    if (!id || e.type === "replayed") continue;
    if (e.outcome === "merge_tree_unverified") delayed.add(id);
    if (e.step === "retry" && e.outcome === "unexpected_park") {
      retried.add(id);
      stops.delete(id);
    } else if ((e.step === "unexpected" || e.step === "park") && !stops.has(id))
      stops.set(id, e.step);
  }
  return { delayed, stops, retried };
}
function applyRecovery(rows: Row[], events: JournalEvent[], parked: Set<string>) {
  const { delayed, stops, retried } = recoveryHistory(events);
  for (const row of rows) {
    if (row.tree === "certified" && delayed.has(row.batchId)) row.rechecked = true;
    if (retried.has(row.batchId)) row.crewRetry = true;
    if (!parked.has(row.batchId) || !row.cause || stops.get(row.batchId) !== "unexpected") continue;
    row.crewError = true;
    row.cause = null;
    row.waiting = false;
    row.blockers = [];
    for (const finding of row.findings) finding.outcome = "Not merged.";
  }
}
function library(source: LibrarySource, events: readonly JournalEvent[]) {
  const { name, survey, batches, archive } = source;
  const own = events.filter((e) => e.evidence.target === name);
  const stats = archive?.data?.numbers ?? reportSnapshot(batches, own).numbers;
  const signatures = new Map<string, string>();
  for (const e of own)
    if (e.evidence.signatures) signatures.set(`${e.batch}:${e.attempt}`, e.evidence.signatures);
  const rows = archive
    ? archiveRows(name, own, archive)
    : batches
        .filter(
          (b) =>
            b.pullRequest ??
            (b.state === "parked" || b.state === "merged" || b.attempts.length > 0),
        )
        .map((b) => evidenceRow(name, b, signatures));
  const parked = archive
    ? rows.filter((r) => r.waiting)
    : batches.filter((b) => b.state === "parked");
  const parkedIds = new Set(parked.map((b) => b.batchId));
  applyRecovery(rows, own, parkedIds);
  latestFiles(rows, own);
  const typed = rows.reduce((n, r) => n + r.typed, 0);
  const already = batches
    .filter((b) => b.state === "already_done")
    .reduce((n, b) => n + b.functions.length, 0);
  const after = survey ? survey.before + typed + already : null;
  const end = own.findLast((e) => e.step === "end_shift")?.outcome;
  const setup = own.findLast(
    (e) => e.step === "misconfigured" || (e.step === "end_shift" && e.outcome !== "misconfigured"),
  );
  const error = source.error ?? (setup?.step === "misconfigured" ? setup.outcome : null);
  const started = !!survey || !!archive?.data || !!batches.length || !!end;
  return {
    name,
    project: source.project ?? null,
    ...(source.opinion && { opinion: source.opinion }),
    reconstructed: null as { baseSha: string; origin: "plan" | "first claim" } | null,
    error,
    started,
    stopped: end === "library_stopped",
    stats: archive && !archive.data ? { ...stats, parked: parked.length } : { ...stats, typed },
    rows,
    typed,
    before: survey?.before ?? null,
    after,
    left: survey && after !== null ? survey.total - after : null,
    merged: rows.filter((r) => r.merged).length,
    waiting: rows.filter((r) => r.waiting).length,
    already,
  };
}
export type LibraryFacts = ReturnType<typeof library>;
type Item = Pick<Row, "file" | "pr" | "library" | "reason" | "targets" | "blockers">;
export function decisionNames(item: Item) {
  const names = (item.blockers ?? []).flatMap((b) => (b.name ? [b.name] : []));
  return [...new Set(names.length ? names : item.targets)];
}
function decisionAdvice(cause: Cause, items: Item[]) {
  if (cause !== "debt") return advice[cause];
  const issues = items.flatMap((item) => item.blockers);
  const complex = issues.filter((issue) => issue.complex);
  if (!complex.length || items.some((item) => !item.blockers.some((issue) => issue.complex)))
    return advice.debt;
  const subject = complex.length === 1 ? "1 function was" : `${complex.length} functions were`;
  const action =
    issues.length === complex.length ? "simplify the code first" : "fix the old issues first";
  return `${subject} already too complex for SonarQube. Accept the old issues and merge, or ${action}.`;
}
function decisions(libraries: LibraryFacts[]) {
  const byCause = new Map<Cause, Item[]>();
  function add(cause: Cause, { file, pr, library, reason, targets, blockers }: Item) {
    const items = byCause.get(cause) ?? [];
    items.push({ file, pr, library, reason, targets, blockers });
    byCause.set(cause, items);
  }
  for (const lib of libraries) {
    for (const row of lib.rows) if (row.cause) add(row.cause, row);
    if (lib.error && !lib.rows.some((r) => r.cause === "gate"))
      add("setup", {
        library: lib.name,
        file: "",
        pr: null,
        reason: lib.error,
        targets: [],
        blockers: [],
      });
  }
  // Clearable checks first, then larger groups. The ledger keeps every cause.
  const priority = (cause: Cause) => (cause === "debt" ? 0 : 1);
  return Array.from(byCause, ([cause, items]) => ({
    cause,
    items,
    advice: decisionAdvice(cause, items),
  })).toSorted((a, b) => priority(a.cause) - priority(b.cause) || b.items.length - a.items.length);
}
function totals(rows: Row[], groups: ReturnType<typeof decisions>) {
  const merged = rows.filter((r) => r.merged);
  const failures = rows.flatMap((r) => r.findings);
  return {
    typed: merged.reduce((n, r) => n + r.typed, 0),
    merged: merged.length,
    waiting: rows.filter((r) => r.waiting).length,
    decisions: groups.reduce((n, g) => n + g.items.length, 0),
    seen: merged.reduce((n, r) => n + r.seen, 0),
    unknown: merged.reduce((n, r) => n + r.unknown, 0),
    proven: merged.filter((r) => r.certificate).length,
    checked: merged.filter((r) => r.gate === "passed").length,
    any: merged.reduce((n, r) => n + (r.any ?? 0), 0),
    omitted: merged.reduce((n, r) => n + r.omitted.length, 0),
    rejected: failures.filter((f) => f.kind === "rejected" || f.kind === "unchanged").length,
    red: failures.filter((f) => f.kind === "gate").length,
    timedOut: failures.filter((f) => f.kind === "timeout").length,
    other: failures.filter((f) => ["new", "human", "retry"].includes(f.kind)).length,
  };
}
export function morningFacts(
  sources: readonly LibrarySource[],
  events: readonly JournalEvent[],
  zone: string,
  crashes: readonly string[] = [],
) {
  const libraries = sources.map((s) => library(s, events));
  const rows = libraries.flatMap((l) => l.rows);
  const groups = decisions(libraries);
  const catches = rows
    .flatMap((r) =>
      r.findings.flatMap((f) =>
        f.pick ? [{ id: f.pick, library: r.library, file: r.file, pr: r.pr, ...f }] : [],
      ),
    )
    .toSorted((a, b) => b.priority - a.priority);
  const errors = events
    .filter((e) => e.type === "error" || e.step === "misconfigured" || e.step === "unexpected")
    .map((e) => {
      const raw = `${e.evidence.target ?? "Shift"}: ${e.outcome}`;
      const id = e.batch ?? e.evidence.batch;
      const row = rows.find((r) => r.library === e.evidence.target && r.batchId === id);
      // A later comparison can supersede an earlier warning. Keep the original
      // diagnostics in the ledger, but describe the final evidence on the page.
      if (e.outcome === "merged_on_moved_base" || e.outcome === "merge_tree_unverified") {
        if (row?.tree) return { raw, ledgerOnly: true };
        return e.outcome === "merged_on_moved_base"
          ? `${e.evidence.target ?? "Shift"}: the base branch changed before the merge.`
          : `${e.evidence.target ?? "Shift"}: we have not yet confirmed that the merge matches the checked version.`;
      }
      if (e.step !== "unexpected") return raw;
      return {
        raw,
        file: row?.file ?? e.evidence.file,
        parked: !!row?.crewError,
        ledgerOnly: !!row?.crewRetry,
      };
    });
  for (const lib of libraries) if (lib.error) errors.push(`${lib.name}: ${lib.error}`);
  const recoveries = events.filter((e) => e.step === "resume").map((e) => e.outcome);
  const cleanup = events
    .filter((e) => e.step === "cleanup" && e.outcome === "deferred")
    .map(
      ({ evidence }) =>
        `${evidence.target ?? "Shift"}: temporary folder left behind (${evidence.detail ?? "busy"})`,
    );
  return {
    libraries,
    groups,
    catches,
    totals: totals(rows, groups),
    time: timeline(events, zone, crashes, rows),
    errors: [...new Set(errors)],
    recoveries,
    cleanup,
  };
}
export type MorningFacts = ReturnType<typeof morningFacts>;
