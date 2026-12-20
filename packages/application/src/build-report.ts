import type { BatchStore, Journal, StoredBatch } from "./ports.ts";

export type ReportLine = {
  readonly text: string;
  readonly evidence: Readonly<Record<string, string>>;
};

export type ReportData = {
  readonly merged: readonly ReportLine[];
  readonly needsDecision: readonly ReportLine[];
  readonly wentWrong: readonly ReportLine[];
  readonly crashesAndResumes: readonly ReportLine[];
  readonly numbers: {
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
  return batch.attempts.at(-1)?.headSha ?? "";
}

function certificateId(batch: StoredBatch): string {
  return batch.attempts.at(-1)?.certificate?.headSha ?? "";
}

export async function buildReport(deps: BuildReportDeps): Promise<ReportData> {
  const batches = await deps.store.list();
  const events = await deps.journal.list();

  const merged: ReportLine[] = [];
  const needsDecision: ReportLine[] = [];
  const wentWrong: ReportLine[] = [];

  let mergedCount = 0;
  let parkedCount = 0;
  let attempts = 0;

  for (const batch of batches) {
    attempts += batch.attempts.length;
    if (batch.state === "merged") {
      mergedCount += 1;
      merged.push({
        text: `Merged ${batch.file}`,
        evidence: {
          batch: batch.batchId,
          pullRequest: batch.pullRequest?.url ?? "",
          commit: headSha(batch),
          certificate: certificateId(batch),
        },
      });
    } else if (batch.state === "parked") {
      parkedCount += 1;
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

  return {
    merged,
    needsDecision,
    wentWrong,
    crashesAndResumes,
    numbers: { batches: batches.length, merged: mergedCount, parked: parkedCount, attempts },
  };
}
