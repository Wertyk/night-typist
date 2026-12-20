import { decisionNames, type MorningFacts } from "./morning-facts.ts";
import { clip, count, sonarRemark } from "./morning-format.ts";
import { omissions } from "./morning-omissions.ts";
import { advice, type Cause, type Row } from "./morning-rows.ts";

const proof =
  "The merged version is proven to change nothing but hints; it runs exactly as before. Only whether the hint describes the values correctly is open.";

type Place = {
  state: "waiting" | "human" | "merged" | "left out";
  subjects: string[];
  pull: number | null;
  text: string;
  cause?: Cause;
  issueCount?: number;
};
function pullReference(pr: Row["pr"]) {
  return pr ? ` (#${pr.number})` : "";
}
function location({ library, file, pr }: Pick<Row, "library" | "file" | "pr">) {
  return `In \`${library}\`, \`${file}\`${pullReference(pr)}`;
}
function decision(cause: Cause, item: MorningFacts["groups"][number]["items"][number]): Place {
  const names = item.pr ? decisionNames(item).slice(0, 5) : [];
  const blockers = item.blockers ?? [];
  const functions = names.map((name) => {
    const score = blockers.find((b) => b.name === name && b.complexity)?.complexity;
    return score ? `\`${name}\` (complexity ${score})` : `\`${name}\``;
  });
  const status = item.pr ? "is waiting for review" : "was left for a human";
  const lines = [`${location(item)} ${status}.`];
  if (functions.length) lines.push(`For review: ${functions.join(", ")}.`);
  if (cause === "debt" && blockers.length === 1)
    lines.push(
      "SonarQube stopped this change for one existing issue. It was already there before the hints. Accept it and merge, or fix it first.",
    );
  else lines.push(advice[cause]);
  for (const b of blockers) if (!b.complex) lines.push(`SonarQube ${sonarRemark(b.message)}`);
  return {
    state: item.pr ? "waiting" : "human",
    subjects: [item.file, ...names],
    pull: item.pr?.number ?? null,
    cause,
    issueCount: blockers.length,
    text: lines.join(" "),
  };
}
function decisions(facts: MorningFacts): Place[] {
  const places: Place[] = [];
  for (const { cause, items } of facts.groups) {
    if (cause === "setup" || cause === "closed") continue;
    for (const item of items.slice(0, 5)) {
      if (!item.file || item.pr?.state === "closed" || item.pr?.state === "merged") continue;
      places.push(decision(cause, item));
    }
  }
  return places;
}
function untested(row: Row): Place[] {
  if (!row.merged || !row.certificate) return [];
  return row.unseen.map((name) => ({
    state: "merged",
    subjects: [name],
    pull: row.pr?.number ?? null,
    text: `${location(row)}: tests did not call ${count(row.unseen.length, "function")} whose hints we merged here${row.unseen.length === 1 ? ":" : ", including"} \`${name}\`. ${proof}`,
  }));
}
function leftOut(facts: MorningFacts): Place[] {
  // The missing hint isn't part of the surrounding merge. Don't offer that PR as its subject.
  return omissions(facts).prerequisites.map(({ row, name, reason }) => ({
    state: "left out",
    subjects: [name],
    pull: null,
    text: `In \`${row.library}\`, we left out a hint for \`${name}\` in \`${row.file}\`. ${reason}`,
  }));
}
function findings(facts: MorningFacts) {
  // A finding describes a particular try, not the version we finally merged.
  const proven = new Set(
    facts.libraries
      .flatMap((l) => l.rows)
      .filter((r) => r.merged && r.certificate)
      .flatMap((r) => r.findings.map((f) => f.pick)),
  );
  const codeChanged = facts.catches.some((c) => c.reasonCode === "logic_changed");
  return facts.catches
    .filter((c) => !codeChanged || c.reasonCode !== "mypy_error")
    .map((c) => {
      const ref = pullReference(c.pr);
      const message = clip(c.message, 260);
      const text =
        c.check === "Witness"
          ? `${message} ${c.outcome}${ref}`
          : `In \`${c.file}\`${ref}, ${c.check} found ${message} ${c.outcome}`;
      return { id: c.id, text: proven.has(c.id) ? `${text} ${proof}` : text };
    });
}
export function reporterOffer(facts: MorningFacts) {
  const merged = facts.libraries.flatMap((lib) => lib.rows.flatMap(untested).slice(0, 4));
  const places = [...decisions(facts), ...merged, ...leftOut(facts)];
  const starts = places.map((place, i) => ({ id: `s${i + 1}`, ...place }));
  return { starts, catches: findings(facts), noStart: starts.length ? null : plainNote(facts) };
}
export function plainNote({ totals: t, time }: MorningFacts) {
  const first = time.end ? "The shift has ended." : "The shift is still running.";
  const changes = t.merged
    ? "The ledger links the merged changes to their checks."
    : "Nothing merged.";
  const next = t.decisions ? "Start with the choices below." : "Nothing is waiting for review.";
  return `${first} ${changes} ${next}`;
}
