import type { Certificate } from "@night-typist/domain";
import type { AttemptRecord, StoredBatch } from "./ports.ts";

export function hints(batch: StoredBatch, attempt: AttemptRecord, certificate: Certificate) {
  const typed: string[] = [],
    omitted: string[] = [];
  let confirmed = 0;
  for (const { qualname } of batch.functions) {
    const fn = certificate.functions.find((f) => f.qualname === qualname);
    if (fn?.annotated) {
      typed.push(qualname);
      if (fn.witnessed) confirmed++;
      continue;
    }
    const why =
      attempt.omissions?.[qualname] ??
      certificate.reasons.find((r) => r.function === qualname)?.message ??
      "No hint in the certified change; no reason was supplied.";
    omitted.push(`${qualname}: ${why}`);
  }
  const anyReasons = (certificate.newAnyPlaces ?? []).flatMap((place) => {
    const reason = attempt.anyReasons?.[place]?.trim();
    return reason ? [`${place}: ${reason}`] : [];
  });
  return { typed, confirmed, omitted, anyReasons };
}
function bullet(line: string) {
  const safe = line
    .replaceAll(
      /\b(?:mypy|tirion|witness|omega|ollama|sonarqube|deepseek[\w.:-]*)\b/gi,
      "the check",
    )
    .replaceAll(/[<>`[\]]/g, (c) => `&#${c.codePointAt(0)};`);
  return `- ${safe}`;
}
export function describeHints(
  batch: StoredBatch,
  attempt: AttemptRecord,
  certificate: Certificate,
) {
  const { typed, omitted, confirmed, anyReasons } = hints(batch, attempt, certificate);
  const checks: Record<string, string> = {
    scope: "Only the intended file changed",
    syntax: "Valid syntax",
    same_program: "Program unchanged",
    comments: "Comments preserved",
    tests: "Tests",
    mypy: "Static type checks",
    runtime_evidence: "Observed values match the hints",
  };
  const results = { passed: "Passed", failed: "Failed", skipped: "Not checked" };
  const table = certificate.checks.map(
    ({ name, status }) => `| ${checks[name] ?? "Additional check"} | ${results[status]} |`,
  );
  const names = typed.join(", ") || "no function signatures";
  const left = omitted.map(bullet);
  const body = [
    `Functions: ${names}`,
    "",
    `Certificate for ${certificate.headSha}:`,
    "",
    "| Check | Result |",
    "| --- | --- |",
    ...table,
    "",
    `${confirmed} of ${typed.length} typed functions were confirmed by real calls.`,
    "",
    ...(anyReasons.length ? ["Kept as Any on purpose:", ...anyReasons.map(bullet), ""] : []),
    "Left out:",
    ...(left.length ? left : ["None."]),
  ].join("\n");
  return { title: `Add type hints to ${batch.file}: ${names}`, body };
}
