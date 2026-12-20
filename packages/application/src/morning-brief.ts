import type { MorningFacts } from "./morning-facts.ts";
import { clip, count, sonarRemark } from "./morning-format.ts";
import { highlights } from "./morning-highlights.ts";
import { omissions } from "./morning-omissions.ts";
import { duration } from "./morning-time.ts";

function context(facts: MorningFacts) {
  const { libraries, time, totals } = facts;
  const lines: string[] = [];
  for (const lib of libraries) {
    const name = `\`${lib.name}\``;
    if (lib.error) lines.push(`We could not work on ${name}. ${clip(lib.error)}`);
    if (lib.merged) lines.push(`We merged ${count(lib.merged, "pull request")} in ${name}.`);
    if (lib.started && lib.left === 0 && !lib.waiting)
      lines.push(`Every function in ${name} has hints.`);
    const missed = lib.rows.flatMap((row) => row.unseen);
    if (missed.length)
      lines.push(
        `Tests did not call ${count(missed.length, "function")} whose hints we merged in ${name}: ${missed
          .slice(0, 4)
          .map((n) => `\`${n}\``)
          .join(
            ", ",
          )}${missed.length > 4 ? " and others" : ""}. Only static checks cover those hints.`,
      );
  }
  for (const { row, name, reason } of omissions(facts).selected) {
    lines.push(`In \`${row.library}\` we deliberately left \`${name}\` without a hint. ${reason}`);
  }
  if (time.crashes.length) lines.push(`The shift crashed ${count(time.crashes.length, "time")}.`);
  if (time.outageMs) lines.push(`We lost ${duration(time.outageMs)} to service interruptions.`);
  if (totals.any) lines.push(`The changed files contain ${count(totals.any, "use")} of Any.`);
  return lines;
}
export function reporterOffer(facts: MorningFacts) {
  const standout = highlights(facts);
  const sentences = standout.map((h) => h.text);
  for (const group of facts.groups.slice(0, 5)) {
    const work = group.items.slice(0, 5).map((item) => {
      const ref = item.pr ? ` (#${item.pr.number})` : "";
      return `\`${item.file || item.library}\`${ref}`;
    });
    sentences.push(`${group.advice} This affects ${work.join(", ")}.`);
    for (const item of group.items.slice(0, 5)) {
      for (const issue of item.blockers ?? []) {
        if (!issue.complex)
          sentences.push(`In \`${item.file}\`, SonarQube ${sonarRemark(issue.message)}`);
      }
    }
  }
  sentences.push(...context(facts));
  // Keep the mypy finding for “What went wrong”, not as an alternative to a code change.
  const codeChanged = facts.catches.some((c) => c.reasonCode === "logic_changed");
  const catches = facts.catches
    .filter((c) => !codeChanged || c.reasonCode !== "mypy_error")
    .map((c) => {
      const ref = c.pr ? ` (#${c.pr.number})` : "";
      const message = clip(c.message, 260);
      const text =
        c.check === "Witness"
          ? `${message} ${c.outcome}${ref}`
          : `In \`${c.file}\`${ref}, ${c.check} found ${message} ${c.outcome}`;
      return { id: c.id, text };
    });
  if (!sentences.length && !catches.length) sentences.push("There is no work recorded yet.");
  return { sentences, catches, highlights: standout };
}
