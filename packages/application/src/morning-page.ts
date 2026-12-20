import { type Handover, plainHandover } from "./handover.ts";
import { decisionNames, type LibraryFacts, type MorningFacts } from "./morning-facts.ts";
import { certificate, clip, count, format, type Ink, sonarRemark } from "./morning-format.ts";
import { hardest } from "./morning-highlights.ts";
import { renderLedger } from "./morning-ledger.ts";
import { omissions } from "./morning-omissions.ts";
import { recoveryLines } from "./morning-recovery.ts";
import { nightStrip } from "./morning-strip.ts";
import { pageStyles } from "./morning-style.ts";
import { duration, localTime } from "./morning-time.ts";
import { opinionSummary } from "./second-opinion.ts";

type Section = { heading: string; lines: string[]; table?: string };
function headline({ totals: t }: MorningFacts) {
  const action = t.decisions === 1 ? "1 thing needs you." : `${t.decisions} things need you.`;
  if (t.merged && !t.proven && !t.typed)
    return `${count(t.merged, "pull request")} merged. We could not verify the new hints. ${t.decisions ? action : "No decisions waiting."}`;
  const result = t.merged
    ? `${count(t.typed, "function")} got type hints in ${count(t.merged, "merged pull request")}.`
    : "No pull requests merged.";
  return `${result} ${t.decisions ? action : "No decisions waiting."}`;
}
const endings: Record<string, string> = {
  complete: "Finished",
  shift_end: "Time was up",
  token_budget: "Work budget reached",
  max_batches: "Work limit reached",
  interrupted: "Shift interrupted",
  misconfigured: "Setup failed",
  unexpected_errors: "Stopped after repeated errors",
  library_stopped: "Stopped work on this library",
};
function hours({ time: t }: MorningFacts, ink: Ink) {
  const state = t.end ? (endings[t.end] ?? "Ended") : "still running";
  if (!t.recorded) return `${state} · No times recorded`;
  const clock = localTime(t.zone);
  return `${clock(t.first)} to ${clock(t.last)} ${ink.text(t.zone)} · ${duration(t.last - t.first)} elapsed · Longest stretch alone: ${duration(t.longest)} · Stopped ${count(t.stops, "time")} · ${ink.link(state, "events.jsonl")}`;
}
type Item = MorningFacts["groups"][number]["items"][number];
function affected(item: Item, name: string | null, ink: Ink) {
  if (!item.pr) return ink.pull(item);
  if (!name)
    return `${ink.code(item.file)} (${ink.pull(item)}, ${ink.link("analysis", ink.analysis(item))})`;
  const complexity = item.blockers?.find((b) => b.name === name && b.complexity)?.complexity;
  const label = complexity ? `complexity ${complexity}` : "analysis";
  const link = ink.link(label, ink.analysis(item));
  const omitted = item.targets?.includes(name) ? "" : ", no new hint";
  return `${ink.code(name)} (${link}, ${ink.pull(item)}${omitted})`;
}
function decisionLinks(items: Item[], ink: Ink) {
  const subjects = items.flatMap((item) => {
    const names = item.pr ? decisionNames(item) : [];
    return (names.length ? names : [null]).map((name) => ({ item, name }));
  });
  const shown = subjects.slice(0, 6);
  const links = shown.map(({ item, name }) => affected(item, name, ink));
  const more = subjects.length - shown.length;
  if (more) links.push(ink.link(`and ${more} more`, "ledger.md#decisions"));
  const visible = new Set(shown.map(({ item }) => item));
  const remarks = [...visible].flatMap((item) =>
    (item.blockers ?? [])
      .filter((b) => !b.complex || !b.name)
      .map((b) => ({ item, message: b.message })),
  );
  return { links, remarks };
}
function needs(f: MorningFacts, ink: Ink) {
  if (!f.groups.length)
    return [`Nothing needed from you. ${ink.link("See the ledger", "ledger.md")}.`];
  const lines = f.groups.slice(0, 5).flatMap(({ advice, items, cause }) => {
    const { links, remarks } = decisionLinks(items, ink);
    const first = items[0];
    const why = first && cause === "review" ? ink.text(clip(first.reason, 90)) : "";
    const split = advice.indexOf(".") + 1;
    const decision = [
      ink.strong(advice.slice(0, split)),
      ink.text(advice.slice(split)),
      why,
      links.join(" · "),
    ]
      .filter(Boolean)
      .join(" ");
    if (cause !== "debt") return [decision];
    const extra = remarks
      .slice(0, 2)
      .map(
        ({ item, message }) =>
          `For ${ink.pull(item)}, SonarQube also ${ink.prose(sonarRemark(message))}`,
      );
    if (remarks.length > 2) extra.push(ink.link("Other existing issues", "ledger.md"));
    return [decision, ...extra];
  });
  if (f.groups.length > 5)
    lines.push(ink.link("Other decisions and options", "ledger.md#decisions"));
  return lines;
}
function interruptions({ time: t, recoveries }: MorningFacts, ink: Ink) {
  const notes = [];
  if (t.outages) {
    const pending = t.unresolved ? " (not all restored)" : "";
    notes.push(`${count(t.outages, "outage")} cost ${duration(t.outageMs)}${pending}`);
  }
  if (t.reworkMs) notes.push(`${duration(t.reworkMs)} on versions sent back`);
  if (t.pauses)
    notes.push(`${count(t.pauses, "pause")} for service limits: ${duration(t.pauseMs)}`);
  if (t.crashes.length)
    notes.push(ink.link(count(t.crashes.length, "crash", "crashes"), "crashes.log"));
  if (t.stops)
    notes.push(
      `stopped and started again ${count(t.stops, "time")} (${duration(t.down)} recorded downtime)`,
    );
  if (recoveries.includes("torn_tail")) notes.push("repaired an incomplete log entry");
  if (recoveries.includes("checkpoint_set_aside"))
    notes.push("recovered from an unreadable saved step");
  return notes;
}
type Catch = MorningFacts["catches"][number];
function witnessStory(issue: Omit<Catch, "id">, ink: Ink) {
  return `${ink.prose(clip(issue.message, 260))} ${ink.text(issue.outcome)} ${ink.link("Witness", certificate(issue.head))} · ${ink.pull(issue)}`;
}
function story(f: MorningFacts, caught: Catch, ink: Ink) {
  if (caught.check === "Witness") return witnessStory(caught, ink);
  const target = f.libraries
    .flatMap((l) => l.rows)
    .find((r) => r.findings.some((finding) => finding.pick === caught.id));
  const names = target ? decisionNames(target) : [];
  const where = ink.code(names[0] ?? caught.file);
  return `${where} — ${ink.text(clip(caught.message, 260))} ${ink.text(caught.outcome)} ${ink.link(caught.check, ink.analysis(caught))} · ${ink.pull(caught)}`;
}
function worst(f: MorningFacts, ink: Ink, selected: Catch | undefined) {
  const rows = f.libraries.flatMap((l) => l.rows);
  const caught = f.catches.find((c) => c.id !== selected?.id && c.message !== selected?.message);
  if (caught) return story(f, caught, ink);
  const top = hardest(
    rows.filter((row) => !row.findings.some((issue) => issue.pick === selected?.id)),
  );
  if (top) {
    const why = top.row.cause === "debt" ? "was already too complex" : "was too complex";
    const score = ink.link(`complexity score of ${top.score}`, ink.analysis(top.row));
    return `${ink.code(top.name)} ${why} for SonarQube. It stopped ${ink.pull(top.row)} with a ${score}.`;
  }
  const row = rows.find((r) => !r.crewError && r.findings.some((issue) => !issue.pick));
  if (row?.cause === "debt")
    return `SonarQube held back ${ink.pull(row)} because of existing issues in ${ink.code(row.file)}.`;
  const issue = row?.findings.find((issue) => !issue.pick);
  if (row && issue?.check === "Witness") return witnessStory({ ...row, ...issue }, ink);
  if (row && issue)
    return `${ink.code(row.targets?.[0] ?? row.file)} — ${ink.text(clip(issue.message))} ${ink.text(issue.outcome)} ${ink.pull(row)}`;
  if (f.errors.length) return "";
  if (f.time.crashes.length) return "The shift crashed.";
  if (f.time.outages) return "A service interruption held up the work.";
  return "";
}
function leftAlone({ deliberate, selected }: ReturnType<typeof omissions>, ink: Ink) {
  const examples = selected.map(
    ({ row, name, reason }) => `${ink.code(name)} (${ink.pull(row)}). ${ink.prose(reason)}`,
  );
  return [
    `We left out ${count(deliberate, "hint")}. ${ink.link("All reasons", "ledger.md")}`,
    ...examples,
  ];
}
function failureCounts(f: MorningFacts, ink: Ink, unexplained: number) {
  const { totals: t } = f;
  const notes = interruptions(f, ink);
  if (t.rejected)
    notes.unshift(
      count(t.rejected, "version rejected by the checks", "versions rejected by the checks"),
    );
  if (t.red) notes.push(count(t.red, "failed SonarQube check"));
  if (t.timedOut) notes.push(count(t.timedOut, "analysis timed out", "analyses timed out"));
  if (t.other) notes.push(count(t.other, "other check sent back", "other checks sent back"));
  const summary = notes.length ? [`${notes.join("; ")}.`] : [];
  if (unexplained) summary.push(`Hints left out: ${unexplained} without a reason given.`);
  return summary.join(" ");
}
function explainError(error: MorningFacts["errors"][number], ink: Ink) {
  if (typeof error === "string") return ink.text(clip(error));
  const file = error.file ? ` (${ink.code(error.file)})` : "";
  if (!error.parked) return `Something went wrong on our side${file}.`;
  if (/\bENOTEMPTY\b|directory not empty/i.test(error.raw))
    return `We lost one finished change to our own housekeeping: a temporary folder could not be removed${file}. It can be tried again.`;
  return `An error on our side stopped work${file}. It can be tried again.`;
}
function wentWrong(f: MorningFacts, ink: Ink, selected: Catch | undefined, unexplained: number) {
  const { time } = f;
  const lines = recoveryLines(f, ink, true);
  const problem = worst(f, ink, selected);
  if (problem) lines.push(problem);
  const visible = f.errors.filter((error) => typeof error === "string" || !error.ledgerOnly);
  const errors = visible.slice(0, 2).map((error) => explainError(error, ink));
  if (visible.length > 2)
    errors.push(ink.link(`${visible.length - 2} more errors`, "ledger.md#shift-record"));
  if (errors.length) lines.push(`${errors.join(" · ")} · ${ink.link("Log", "events.jsonl")}`);
  const counts = failureCounts(f, ink, unexplained);
  if (counts) lines.push(`${counts} ${ink.link("Details", "ledger.md")}`);
  if (time.gaps.length) {
    const clock = localTime(time.zone);
    const gaps = time.gaps
      .slice(0, 3)
      .map((g) => `${clock(g.from)}–${clock(g.to)} (${duration(g.to - g.from)})`);
    const more = time.gaps.length - gaps.length;
    const rest = more ? ` and ${more} more` : "";
    lines.push(`${ink.link("No events", "ledger.md#shift-record")}: ${gaps.join(", ")}${rest}.`);
  }
  if (!lines.length)
    lines.push(
      `No failures recorded. Checked ${ink.link("decisions, certificates and SonarQube results", "ledger.md")} and the ${ink.link("log for interruptions", "events.jsonl")}.`,
    );
  return lines;
}
function precision(f: MorningFacts, ink: Ink) {
  const rows = f.libraries
    .flatMap((l) => l.rows)
    .filter((row) => row.merged && row.newHints !== undefined);
  if (!rows.length) return "Counts of new hints using Any are unavailable.";
  const places = rows.reduce((n, r) => n + (r.newHints ?? 0), 0);
  const any = rows.reduce((n, r) => n + (r.any ?? 0), 0);
  const explained = rows.reduce((n, r) => n + (r.anyReasons?.length ?? 0), 0);
  const scope =
    rows.length === f.totals.merged
      ? ""
      : `Across ${rows.length} of ${f.totals.merged} merges with counts, `;
  return `${scope}${any} of ${places} new hints say ${ink.code("Any")}, which checks nothing; for ${explained} the crew says why.`;
}
function trust(f: MorningFacts, ink: Ink) {
  const { totals: t } = f;
  if (!t.merged) return [`No merged changes to verify. ${ink.link("Check record", "ledger.md")}`];
  const rows = f.libraries.flatMap((l) => l.rows).filter((r) => r.merged);
  const first = rows.find((r) => r.certificate);
  const proof = first
    ? ink.link("certificate", certificate(first.certificate))
    : "no matching certificate";
  const scope =
    t.proven === t.merged && t.merged > 1 ? `all ${t.merged}` : `${t.proven} of ${t.merged}`;
  const unseen = rows.flatMap((r) => r.unseen.map((name) => ({ name, head: r.certificate })));
  const names = unseen.slice(0, 10).map(({ name, head }) => ink.link(name, certificate(head)));
  if (unseen.length > 10) names.push(ink.link(`${unseen.length - 10} more`, "ledger.md"));
  const lines = [
    `Only annotations changed: proven for ${scope} merged pull ${t.merged === 1 ? "request" : "requests"} (${proof} · ${ink.link("all evidence", "ledger.md")}).`,
    `Real values passed through ${t.seen} of ${t.typed} newly hinted functions in tests. ${precision(f, ink)}`,
  ];
  if (unseen.length) {
    const checks =
      t.checked === t.merged
        ? "Only mypy and SonarQube checked these hints."
        : "Check the static results in the ledger.";
    lines.push(`Not seen in tests (${unseen.length}): ${names.join(", ")}. ${checks}`);
  }
  if (t.proven < t.merged) lines.push("Counts exclude changes without matching proof.");
  if (t.unknown) lines.push(`Test coverage not recorded for ${t.unknown} functions.`);
  return lines;
}
function progress(l: LibraryFacts, ink: Ink) {
  const setup = l.error ? " · setup failed" : "";
  const status = l.stopped ? " · work stopped" : setup;
  const name = ink.link(l.name, "ledger.md");
  const unknown = l.started ? "Unknown" : "Not started";
  return [
    name + status,
    String(l.before ?? "—"),
    String(l.after ?? "—"),
    String(l.merged),
    String(l.waiting),
    String(l.left ?? unknown),
  ];
}
function sections(f: MorningFacts, note: Handover, ink: Ink): Section[] {
  const caught = f.catches.find((c) => c.id === note.catch);
  const left = omissions(f);
  const result: Section[] = [
    { heading: "Needs you", lines: needs(f, ink) },
    { heading: "What went wrong", lines: wentWrong(f, ink, caught, left.unexplained) },
  ];
  if (caught) result.push({ heading: "Catch of the night", lines: [story(f, caught, ink)] });
  if (left.deliberate)
    result.push({ heading: "Left alone on purpose", lines: leftAlone(left, ink) });
  result.push({ heading: "How far to trust this", lines: trust(f, ink) });
  const opinions = opinionSummary(f, ink);
  if (opinions.length) result.push({ heading: "A second opinion", lines: opinions });
  const rows = f.libraries.slice(0, 8).map((l) => progress(l, ink));
  const lines = [
    "Functions with hints before and after · Pull requests merged · Waiting for review · Functions left",
  ];
  if (f.libraries.length > 8)
    lines.push(ink.link(`${f.libraries.length - 8} more libraries`, "ledger.md"));
  result.push({
    heading: "Per library",
    lines,
    table: ink.table(["Library", "Before", "After", "Merged", "Waiting", "Left"], rows),
  });

  return result;
}
function page(f: MorningFacts, note: Handover, html: boolean) {
  const ink = format(f, html);
  const title = headline(f);
  const time = hours(f, ink);
  const strip = nightStrip(f.time, ink, html);
  const content = sections(f, note, ink);
  const by = note.author === "Reporter" ? "Written by the Reporter" : "From the records";
  const message = ink.prose(note.note);
  const footer = `${ink.link("Pull request ledger", "ledger.md")} · ${ink.link("Raw log", "night-shift.log")} · ${ink.link("Events", "events.jsonl")}`;
  if (!html) {
    const lines = [
      `# ${title}`,
      time,
      ...(strip ? [strip] : []),
      `${message} — *${by}*`,
      ...content.flatMap((s) => [`## ${s.heading}`, ...s.lines, s.table].filter(Boolean)),
      footer,
    ];
    return `${lines.join("\n\n")}\n`;
  }
  const body = content
    .map(({ heading, lines, table }) => {
      const paragraphs = lines.map((line) => `<p>${line}</p>`).join("");
      return `<section><h2>${heading}</h2><div>${paragraphs}${table ?? ""}</div></section>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><title>${title} · Night Typist</title><style>${pageStyles}</style></head>
<body><main><header><div>Night Typist <span>Morning report</span></div><h1>${title}</h1><p>${time}</p>${strip}<p class="note">${message} <small>${by}</small></p></header>
${body}<footer>${footer}</footer></main></body></html>\n`;
}
export function renderMorning(facts: MorningFacts, note = plainHandover(facts)) {
  return {
    html: page(facts, note, true),
    markdown: page(facts, note, false),
    ledger: renderLedger(facts),
  };
}
