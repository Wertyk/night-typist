import type { ReportData, ReportLine } from "./build-report.ts";

function evidenceSuffix(line: ReportLine): string {
  const entries = Object.entries(line.evidence).filter(([, value]) => value !== "");
  if (entries.length === 0) return "";
  const details = entries.map(([key, value]) => `${key}: ${value}`).join(", ");
  return ` (${details})`;
}

function section(title: string, lines: readonly ReportLine[]): string[] {
  if (lines.length === 0) return [`## ${title}`, "", "_None._", ""];
  return [`## ${title}`, "", ...lines.map((line) => `- ${line.text}${evidenceSuffix(line)}`), ""];
}

/** A pure renderer: the report data is produced by `buildReport`; this only turns it into text. */
export function renderReport(data: ReportData): string {
  const { numbers } = data;
  return [
    "# Night shift report",
    "",
    `- Batches: ${numbers.batches}`,
    `- Merged: ${numbers.merged}`,
    `- Parked (need a decision): ${numbers.parked}`,
    `- Functions typed: ${numbers.typed ?? 0}`,
    `- Attempts: ${numbers.attempts}`,
    `- Tokens used: ${numbers.tokensUsed}`,
    ...(numbers.usage
      ? [
          `- Input tokens: ${numbers.usage.input}`,
          `- Cached input tokens: ${numbers.usage.cached}`,
          `- Output tokens: ${numbers.usage.output}`,
        ]
      : []),
    `- Shift ended: ${data.endReason ?? "not recorded"}`,
    "",
    ...section("Merged", data.merged),
    ...section("Hints left out", data.omitted ?? []),
    ...section("Already done", data.alreadyDone ?? []),
    ...section("Needs a decision", data.needsDecision),
    ...section("Went wrong", data.wentWrong),
    ...section("Crashes and resumes", data.crashesAndResumes),
  ].join("\n");
}
