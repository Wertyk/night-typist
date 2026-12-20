import { decisionNames, type LibraryFacts, type MorningFacts } from "./morning-facts.ts";
import { certificate, format, type Ink } from "./morning-format.ts";
import { highlights } from "./morning-highlights.ts";
import { recoveryLines } from "./morning-recovery.ts";
import type { Row } from "./morning-rows.ts";
import { duration, localTime } from "./morning-time.ts";
import { opinionLedger } from "./second-opinion.ts";

function proof(row: Row, ink: Ink) {
  const links = [];
  const sha = row.certificate ?? row.head;
  if (sha) links.push(ink.link(sha.slice(0, 8), certificate(row.certificate)));
  if (row.gate) links.push(ink.link(`SonarQube: ${row.gate}`, ink.analysis(row)));
  return links.join(" · ");
}
function details(row: Row, ink: Ink) {
  const notes = row.findings.some((f) => f.message === row.reason) ? [] : [ink.text(row.reason)];
  const names = row.merged ? row.names : row.targets;
  if (names?.length) notes.push(`Hints: ${ink.text(names.join(", "))}`);
  if (row.tries > 1) notes.push(`${row.tries} tries`);
  if (row.omitted.length) notes.push(`Left out: ${ink.text(row.omitted.join("; "))}`);
  if (row.newHints !== undefined) notes.push(`New hints: ${row.newHints}`);
  if (row.anyReasons?.length)
    notes.push(`Kept as Any on purpose: ${ink.text(row.anyReasons.join("; "))}`);
  const missing = row.anyPlaces?.filter((p) => !row.anyReasons?.some((r) => r.startsWith(`${p}:`)));
  if (missing?.length) notes.push(`Any without a reason: ${ink.text(missing.join(", "))}`);
  if (row.unknown) notes.push(`No call data for ${row.unknown}`);
  for (const f of row.findings) {
    const url = f.check === "SonarQube" ? ink.analysis(row) : certificate(f.head);
    notes.push(
      `${ink.link(f.check, url)}: ${ink.text(f.detail || f.message)} ${ink.text(f.outcome)}`,
    );
  }
  return notes.filter(Boolean).join(" · ");
}
function status(row: Row) {
  if (row.merged) return "Merged";
  if (row.crewError) return "Crew error";
  if (row.pr?.state === "closed") return "Closed";
  return row.cause ? "Needs review" : "In progress";
}
function requests(rows: Row[], ink: Ink) {
  const pulls = rows.filter((row) => row.pr);
  if (!pulls.length) return "No pull requests recorded.";
  return ink.table(
    [
      "Library",
      "Pull request",
      "Status",
      "File",
      "Hinted",
      "Seen",
      "Any",
      "Not seen",
      "Proof",
      "Notes",
    ],
    pulls.map((row) => [
      ink.text(row.library),
      ink.pull(row),
      status(row),
      ink.text(row.file),
      String(row.typed),
      String(row.seen),
      String(row.any ?? "—"),
      ink.text(row.unseen.join(", ")) || "—",
      proof(row, ink),
      details(row, ink),
    ]),
  );
}
function diagnostics(facts: MorningFacts, ink: Ink) {
  const { libraries, time, totals } = facts;
  const clock = localTime(time.zone);
  const crewErrors = libraries.flatMap((l) => l.rows).filter((r) => r.crewError).length;
  const parked = libraries.reduce((n, l) => n + l.stats.parked, 0);
  const lines = [
    "## Shift record",
    "",
    `- Merged: ${totals.merged}`,
    `- Parked (need a decision): ${parked - crewErrors}`,
    ...(crewErrors ? [`- Parked (crew error): ${crewErrors}`] : []),
    `- Functions typed: ${totals.typed}`,
    `- Attempts: ${libraries.reduce((n, l) => n + l.stats.attempts, 0)}`,
    `- Tokens used: ${libraries.reduce((n, l) => n + l.stats.tokensUsed, 0)}`,
    `- Shift ended: ${ink.text(time.end ?? "still running")}`,
  ];
  for (const fact of highlights(facts))
    lines.push(`- ${ink.prose(fact.text)} ${ink.link("Source", fact.source)}`);
  for (const line of recoveryLines(facts, ink)) lines.push(`- ${line}`);
  for (const item of facts.cleanup ?? []) lines.push(`- ${ink.text(item)}`);
  for (const item of facts.recoveries) lines.push(`- ${ink.text(item)}`);
  for (const error of facts.errors)
    lines.push(`- ${ink.text(typeof error === "string" ? error : error.raw)}`);
  for (const { from, to } of time.gaps)
    lines.push(
      `- No events ${clock(from)} to ${clock(to)} ${ink.text(time.zone)} (${duration(to - from)})`,
    );
  for (const lib of libraries) lines.push(...libraryRecord(lib, ink));
  return lines.join("\n");
}
function libraryRecord(lib: LibraryFacts, ink: Ink) {
  const { usage, tokensUsed } = lib.stats;
  const lines = ["", `## ${ink.text(lib.name)}`, ""];
  if (lib.error) lines.push(`- misconfigured: ${ink.text(lib.error)}`);
  else if (!lib.started) lines.push("Not started");
  lines.push(
    `- Hinted: ${lib.before ?? "unknown"} before, ${lib.typed} added, ${lib.already} already done on the base, ${lib.after ?? "unknown"} after; ${lib.left ?? "unknown"} left.`,
    `- Merged: ${lib.merged} · Waiting: ${lib.waiting}`,
    `- Tokens used: ${tokensUsed}`,
  );
  if (lib.reconstructed) {
    const { baseSha, origin } = lib.reconstructed;
    const survey = ink.link("computed later", `survey-${lib.name}.json`);
    lines.push(
      `- Opening survey ${survey} by the Witness at ${ink.text(baseSha.slice(0, 8))} (${ink.text(origin)}).`,
    );
  }
  if (usage)
    lines.push(
      `- Input tokens: ${usage.input}`,
      `- Cached input tokens: ${usage.cached}`,
      `- Output tokens: ${usage.output}`,
    );
  if (lib.opinion) lines.push("", ...opinionLedger(lib.name, lib.opinion, ink));
  return lines;
}
function times({ time }: MorningFacts, ink: Ink) {
  const clock = localTime(time.zone);
  const entries = [
    ...(time.marks ?? []).map((m) => ({
      at: m.at,
      text: `${ink.text(m.library)} #${m.number} ${m.merged ? "merged" : "waiting for review"}`,
    })),
    ...(time.breaks ?? []).map((b) => ({ at: b.from, text: `Outage until ${clock(b.to)}` })),
    ...time.crashes.map((at) => ({ at, text: "Crash" })),
    ...(time.restarts ?? []).map((at) => ({ at, text: "Restart" })),
  ];
  return (
    entries
      .toSorted((a, b) => a.at - b.at)
      .map((e) => `- ${clock(e.at)} ${e.text}`)
      .join("\n") || "No timed outcomes recorded."
  );
}
export function renderLedger(facts: MorningFacts) {
  const ink = format(facts, false);
  const rows = facts.libraries.flatMap((l) => l.rows);
  const other = rows
    .filter((row) => !row.pr)
    .map(
      (row) =>
        `- ${ink.text(row.library)} · ${ink.text(row.file)} — ${status(row)}. ${details(row, ink)}`,
    );
  const sections = [
    "# Night shift ledger",
    "[Morning report](report.md) · [Raw events](events.jsonl)",
    "Hinted and seen count functions in merged pull requests. Any counts new signature places where available; older rows without a new hint count show the last whole-file count, excluded from the new-hint total. A dash means not counted.",
    requests(rows, ink),
    "## Decisions",
    facts.groups
      .map((g) => {
        const entries = g.items.map((item) =>
          [ink.pull(item), ...decisionNames(item).map(ink.code)].join(" "),
        );
        return `- ${g.advice} ${entries.join(", ")}`;
      })
      .join("\n") || "None.",
    "## Without a pull request",
    other.join("\n") || "None.",
    diagnostics(facts, ink),
    "## Night at a glance",
    times(facts, ink),
  ];
  return `${sections.join("\n\n")}\n`;
}
