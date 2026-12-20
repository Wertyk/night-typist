import { hints } from "./hints.ts";
import type { BatchStore, Journal, JournalEvent, StoredBatch } from "./ports.ts";
import { addSpend, type TokenSpend } from "./tokens.ts";

export type ReportLine = {
  readonly text: string;
  readonly evidence: Readonly<Record<string, string>>;
};

export type ReportData = {
  readonly endReason: string | null;
  readonly merged: readonly ReportLine[];
  readonly needsDecision: readonly ReportLine[];
  readonly wentWrong: readonly ReportLine[];
  readonly crashesAndResumes: readonly ReportLine[];
  readonly omitted?: readonly ReportLine[];
  readonly alreadyDone?: readonly ReportLine[];
  readonly numbers: TokenSpend & {
    readonly typed?: number;
    readonly batches: number;
    readonly merged: number;
    readonly parked: number;
    readonly attempts: number;
  };
};

export type BuildReportDeps = {
  readonly store: BatchStore;
  readonly journal: Journal;
};

function headSha(batch: StoredBatch): string {
  return batch.pullRequest?.headSha ?? batch.attempts.at(-1)?.headSha ?? "";
}

function certificateId(batch: StoredBatch): string {
  const head = headSha(batch);
  return (
    batch.attempts.findLast((attempt) => attempt.certificate?.headSha === head)?.certificate
      ?.headSha ?? ""
  );
}

function batchSpend(batch: StoredBatch): TokenSpend {
  return batch.attempts.reduce<TokenSpend>(
    (spend, attempt) => addSpend(spend, attempt),
    batch.pendingGate ?? { tokensUsed: 0 },
  );
}

export function batchTokens(batch: StoredBatch) {
  return batchSpend(batch).tokensUsed;
}

function countHints(batch: StoredBatch, omitted: ReportLine[]) {
  const last = batch.attempts.at(-1);
  if (last?.certificate?.verdict !== "certified") return 0;
  const summary = hints(batch, last, last.certificate);
  for (const text of summary.omitted)
    omitted.push({ text, evidence: { file: batch.file, commit: last.certificate.headSha } });
  return batch.state === "merged" && last.headSha === headSha(batch) ? summary.typed.length : 0;
}

export function reportSnapshot(
  batches: readonly StoredBatch[],
  events: readonly JournalEvent[],
): ReportData {
  const merged: ReportLine[] = [];
  const needsDecision: ReportLine[] = [];
  const wentWrong: ReportLine[] = [];

  let typed = 0;
  const omitted: ReportLine[] = [];
  let attempts = 0;
  let spend: TokenSpend = { tokensUsed: 0 };

  for (const batch of batches) {
    attempts += batch.attempts.length;
    spend = addSpend(spend, batchSpend(batch));
    typed += countHints(batch, omitted);
    if (batch.state === "merged") {
      merged.push({
        text: `Merged ${batch.file}`,
        evidence: {
          batch: batch.batchId,
          pullRequest: batch.pullRequest?.url ?? "",
          commit: headSha(batch),
          certificate: certificateId(batch),
          reason: batch.note ?? "",
        },
      });
    } else if (batch.state === "parked") {
      needsDecision.push({
        text: `Needs a decision: ${batch.file}`,
        evidence: { batch: batch.batchId, reason: batch.note ?? "parked" },
      });
    } else if (batch.state === "rejected") {
      const reason = batch.attempts.at(-1)?.reason ?? "";
      wentWrong.push({
        text: `Failed ${batch.file}: ${reason}`,
        evidence: {
          batch: batch.batchId,
          attempt: String(batch.attempts.at(-1)?.number ?? 0),
          reason,
        },
      });
    }
  }

  const crashesAndResumes: ReportLine[] = events
    .filter((event) => event.type === "shift" && event.step === "resume")
    .map((event) => ({ text: event.outcome, evidence: event.evidence }));

  // The crew journals the budget decision (or completion) as the end_shift outcome.
  const endReason =
    events.findLast((event) => event.type === "shift" && event.step === "end_shift")?.outcome ??
    null;
  for (const event of events)
    if (event.type === "error") wentWrong.push({ text: event.outcome, evidence: event.evidence });
  return {
    endReason,
    merged,
    needsDecision,
    wentWrong,
    crashesAndResumes,
    omitted,
    alreadyDone: batches
      .filter((b) => b.state === "already_done")
      .map((b) => ({ text: b.file, evidence: { batch: b.batchId } })),
    numbers: {
      typed,
      batches: batches.length,
      merged: merged.length,
      parked: needsDecision.length,
      attempts,
      ...spend,
    },
  };
}

export async function buildReport(deps: BuildReportDeps): Promise<ReportData> {
  const batches = await deps.store.list();
  const events = await deps.journal.list();
  const report = reportSnapshot(batches, events);
  const replayed = events.findLast((event) => event.type !== "replayed")?.step === "build_report";
  await deps.journal.append({
    type: replayed ? "replayed" : "shift",
    batch: null,
    attempt: null,
    step: "build_report",
    outcome: replayed ? "replayed" : "reported",
    evidence: {},
  });
  return report;
}
