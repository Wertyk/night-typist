import type { MorningFacts } from "./morning-facts.ts";
import { clip } from "./morning-format.ts";
import type { Row } from "./morning-rows.ts";

type Example = { row: Row; name: string; reason: string };

// Prefer surprises in the code and its callers over a description of a tool or task.
function relevance(reason: string) {
  if (/^(?:same|as above|see above)\b/i.test(reason)) return -1;
  if (/\bfall(?:s|ing)? (?:through|off)|\bimplicit (?:`?None|return)/i.test(reason)) return 3;
  if (/\b(?:callers?|indexes|returns|yields|raises|unpacks|indexable|on success)\b/i.test(reason))
    return 2;
  return /\b(?:return|default|argument|parameter|type|None)\b/i.test(reason) ? 1 : 0;
}
function explanation(reason: string) {
  if (
    /\bcan fall through to an implicit `?None\b/i.test(reason) &&
    /require adding `?return None\b/i.test(reason)
  )
    return "It can fall off the end and return `None`. A correct hint needs a code change first.";
  const text = reason.replace(/^(?:return annotation omitted because |return type: )/i, "");
  const summary = clip(text.charAt(0).toUpperCase() + text.slice(1), 165);
  if (!summary.endsWith(" …")) return summary;
  // When the first sentence alone is too long, prefer the observation to a
  // fragment of the proposed fix. Keep delimiters inside code untouched.
  const clause = summary.split(/; | — but /, 1)[0];
  if (clause && clause !== summary && clause.split("`").length % 2 === 1) return `${clause}.`;
  return summary;
}
export function omissions(facts: MorningFacts) {
  const examples = new Map<string, Example>();
  let deliberate = 0,
    unexplained = 0;
  const rows = facts.libraries.flatMap((l) => l.rows).filter((row) => row.merged);
  for (const row of rows) {
    for (const entry of row.omitted) {
      const split = entry.indexOf(": ");
      const reason = split < 0 ? "" : entry.slice(split + 2).trim();
      if (!reason || /\bno reason (?:was )?(?:supplied|given)\b/i.test(reason)) {
        unexplained++;
        continue;
      }
      deliberate++;
      const summary = explanation(reason);
      if (!examples.has(summary))
        examples.set(summary, { row, name: entry.slice(0, split), reason: summary });
    }
  }
  const selected = [...examples.values()]
    .sort((a, b) => relevance(b.reason) - relevance(a.reason))
    .slice(0, 3);
  return { deliberate, unexplained, selected };
}
