import { hints } from "./hints.ts";
import type { BatchStore, Journal, StoredBatch } from "./ports.ts";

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
  readonly numbers: {
    readonly typed?: number;
    readonly batches: number;
    readonly merged: number;
    readonly parked: number;
    readonly attempts: number;
    readonly tokensUsed: number;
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

export async function buildReport(deps: BuildReportDeps): Promise<ReportData> {
  const batches = await deps.store.list();
  const events = await deps.journal.list();

  const merged: ReportLine[] = [];
  const needsDecision: ReportLine[] = [];
  const wentWrong: ReportLine[] = [];

  let typed = 0;
  const omitted: ReportLine[] = [];
  let mergedCount = 0;
  let parkedCount = 0;
  let attempts = 0;
  let tokensUsed = 0;

  for (const batch of batches) {
    attempts += batch.attempts.length;
    const last = batch.attempts.at(-1);
    if (last?.certificate?.verdict === "certified") {
      const summary = hints(batch, last, last.certificate);
      if (batch.state === "merged" && last.headSha === headSha(batch))
        typed += summary.typed.length;
      for (const text of summary.omitted)
        omitted.push({ text, evidence: { file: batch.file, commit: last.certificate.headSha } });
    }
    for (const attempt of batch.attempts) tokensUsed += attempt.tokensUsed;
    if (batch.state === "merged") {
      mergedCount += 1;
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

  // The crew journals the budget decision (or completion) as the end_shift outcome.
  const endReason =
    events.findLast((event) => event.type === "shift" && event.step === "end_shift")?.outcome ??
    null;
  const replayed = events.findLast((event) => event.type !== "replayed")?.step === "build_report";
  await deps.journal.append({
    type: replayed ? "replayed" : "shift",
    batch: null,
    attempt: null,
    step: "build_report",
    outcome: replayed ? "replayed" : "reported",
    evidence: {},
  });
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
      merged: mergedCount,
      parked: parkedCount,
      attempts,
      tokensUsed,
    },
  };
}
