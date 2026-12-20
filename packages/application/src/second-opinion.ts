import type { MorningFacts } from "./morning-facts.ts";
import { count, type Ink } from "./morning-format.ts";

type Verdict = "same" | "wider" | "narrower" | "different" | "gave_up" | "open" | "missing";
type Place = {
  file: string;
  line: number;
  qualname: string;
  place: string;
  ours: string;
  theirs: string | null;
  verdict: Verdict;
};
export type Opinion = {
  base: string;
  head: string;
  stubs: { package: string; version: string };
  totals: Record<Verdict, number>;
  places: Place[];
};

// A rejected input or an overpromised result can break a caller. Prefer these
// over spelling differences, and don't spend the whole page on one signature.
function priority(p: Place) {
  if (p.verdict === "narrower" && p.place !== "return") return 5;
  if (p.verdict === "gave_up") return 4;
  if (p.verdict === "different") return 3;
  if (p.verdict === "narrower") return 2;
  return p.verdict === "wider" ? 1 : 0;
}
function example(p: Place, ink: Ink) {
  const name = ink.code(p.qualname),
    ours = ink.code(p.ours),
    theirs = ink.code(p.theirs ?? "");
  if (p.verdict === "narrower" && p.place !== "return")
    return `${name} takes more than ${ours} for ${ink.code(p.place)} (${theirs})`;
  return `${name} (${ink.code(p.place)}): ${theirs} instead of ${ours}`;
}
function examples(places: Place[], limit: number, ink: Ink) {
  const chosen = new Map<string, string>();
  for (const p of places.filter(priority).toSorted((a, b) => priority(b) - priority(a))) {
    if (chosen.size === limit) break;
    if (!chosen.has(p.qualname)) chosen.set(p.qualname, example(p, ink));
  }
  return [...chosen.values()];
}
export function opinionSummary(facts: MorningFacts, ink: Ink) {
  const lines: string[] = [];
  let remaining = 3;
  for (const { name, opinion } of facts.libraries) {
    if (!opinion) continue;
    const t = opinion.totals;
    const both = t.same + t.wider + t.narrower + t.different;
    const shown = examples(opinion.places, remaining, ink);
    remaining -= shown.length;
    const text = [
      `${ink.strong(name)}: People have written types for this library too. The crew never saw them tonight (the model may have, in training).`,
      `Both are definite in ${count(both, "place")}: ${t.same} the same, ${t.wider} wider, ${t.narrower} narrower, ${t.different} different.`,
    ];
    if (t.gave_up)
      text.push(
        `The crew gave up on ${count(t.gave_up, "place")} where the stubs are definite (${ink.code("Any")}).`,
      );
    text.push(`${t.open} open, ${t.missing} missing.`);
    if (shown.length) text.push(`Where they know better: ${shown.join("; ")}.`);
    text.push(ink.link("All comparisons", "ledger.md"));
    lines.push(text.join(" "));
  }
  return lines;
}
export function opinionLedger(name: string, opinion: Opinion, ink: Ink) {
  const { stubs, places } = opinion;
  const evidence = ink.link(
    `${stubs.package} ${stubs.version}`,
    `second-opinion/${encodeURIComponent(name)}.json`,
  );
  return [
    `### A second opinion: ${evidence}`,
    ink.table(
      ["File", "Function", "Place", "Ours", "Theirs", "Verdict"],
      places.map((p) => [
        ink.text(`${p.file}:${p.line}`),
        ink.code(p.qualname),
        ink.code(p.place),
        ink.code(p.ours),
        ink.code(p.theirs ?? "—"),
        ink.text(p.verdict),
      ]),
    ),
  ];
}
