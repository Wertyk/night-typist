import type { MorningFacts } from "./morning-facts.ts";
import { count, format } from "./morning-format.ts";
import type { Row } from "./morning-rows.ts";
import { duration, hourTicks, localTime } from "./morning-time.ts";

export type Highlight = { text: string; source: string };
function waitingFile(rows: Row[]): Highlight | undefined {
  const files = new Map<string, { row: Row; names: Set<string>; pulls: Set<number> }>();
  for (const row of rows) {
    if (!row.waiting || !row.pr || row.pr.state === "closed" || !row.targets?.length) continue;
    const key = JSON.stringify([row.library, row.file]);
    const file = files.get(key) ?? { row, names: new Set<string>(), pulls: new Set<number>() };
    for (const name of row.targets) file.names.add(name);
    file.pulls.add(row.pr.number);
    files.set(key, file);
  }
  const busiest = [...files.values()].toSorted((a, b) => b.names.size - a.names.size)[0];
  if (!busiest) return;
  const { row, names, pulls } = busiest;
  const refs = [...pulls].map((n) => `#${n}`).join(", ");
  const functions = [...names]
    .slice(0, 5)
    .map((n) => `\`${n}\``)
    .join(", ");
  return {
    text: `\`${row.file}\` in \`${row.library}\` has the most functions waiting for review (${count(names.size, "function")}, ${refs}): ${functions}${names.size > 5 ? " and others" : ""}.`,
    source: "ledger.md#decisions",
  };
}
export function hardest(rows: Row[]) {
  return rows
    .flatMap((row) =>
      (row.blockers ?? []).flatMap((b) =>
        b.name && b.complexity ? [{ row, name: b.name, score: b.complexity }] : [],
      ),
    )
    .toSorted((a, b) => b.score - a.score)[0];
}
function mostTries(rows: Row[]): Highlight | undefined {
  const row = rows
    .filter((r) => r.tries > 1 && (r.retried || r.targets?.length))
    .toSorted((a, b) => b.tries - a.tries)[0];
  if (!row) return;
  const names = (row.retried ? [row.retried] : row.targets).map((n) => `\`${n}\``).join(", ");
  const result = row.merged ? "before merging" : "without merging";
  return {
    text: `The change to ${names} took the most tries (${row.tries} tries ${result}).`,
    source: "ledger.md",
  };
}
function slowest({ time }: MorningFacts): Highlight | undefined {
  const mark = time.marks
    ?.filter((m) => m.elapsed)
    .toSorted((a, b) => (b.elapsed ?? 0) - (a.elapsed ?? 0))[0];
  if (!mark?.elapsed) return;
  const end = mark.merged ? "merge" : "handoff for review";
  return {
    text: `In \`${mark.library}\`, #${mark.number} took longest, ${duration(mark.elapsed)} from starting work to ${end}.`,
    source: "events.jsonl",
  };
}
function quietest({ time }: MorningFacts): Highlight | undefined {
  if (!time.marks?.length) return;
  const hour = 3600000;
  const periods = hourTicks(time)
    .filter((from) => from + hour <= time.last)
    .map((from) => ({
      from,
      done: time.marks.filter((m) => m.at >= from && m.at < from + hour).length,
    }));
  const low = periods.toSorted((a, b) => a.done - b.done)[0];
  if (!low || periods.length < 2) return;
  const clock = localTime(time.zone);
  const activity = low.done ? count(low.done, "pull request") : "no pull requests";
  return {
    text: `The quietest full hour was ${clock(low.from)} to ${clock(low.from + hour)} ${time.zone}, with ${activity} merged or handed over for review.`,
    source: "events.jsonl",
  };
}
export function highlights(facts: MorningFacts): Highlight[] {
  const rows = facts.libraries.flatMap((l) => l.rows);
  const found = [waitingFile(rows), mostTries(rows), slowest(facts), quietest(facts)].filter(
    (h) => h !== undefined,
  );
  const top = hardest(rows);
  if (top) {
    const { row, name, score } = top;
    const why = row.cause === "debt" ? "was already too complex" : "failed the complexity check";
    const ref = row.pr ? ` in #${row.pr.number}` : "";
    found.push({
      text: `Of the functions holding up a merge, \`${name}\`${ref} ${why} and had the highest SonarQube complexity score (${score}).`,
      source: format(facts, false).analysis(row),
    });
  }
  return found;
}
