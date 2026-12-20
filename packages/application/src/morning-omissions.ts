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
// A surprising return value alone is not evidence that the code must change.
// Look at the full reason: clipping often removes the prerequisite at the end.
function needsCodeChange(reason: string) {
  if (/\b(?:no|not|never|doesn['’]t|won['’]t) (?:need|require|code change)\b/i.test(reason))
    return false;
  return (
    /\b(?:needs?|requires?) (?:a )?(?:(?:code|body) changes?|change to (?:the )?code)\b/i.test(
      reason,
    ) ||
    /\b(?:code changes? (?:is|are) (?:needed|required)|(?:the )?code (?:must|has to|needs to) change)\b/i.test(
      reason,
    ) ||
    /\buntil (?:the )?code changes\b/i.test(reason) ||
    /\b(?:fails?|cannot (?:pass|work)) without changing (?:the )?code\b/i.test(reason) ||
    /\b(?:needs?|requires?) (?:adding `?return\b|changing (?:`|the (?:code|body|caller)))/i.test(
      reason,
    )
  );
}
export function omissions(facts: MorningFacts) {
  const examples = new Map<string, Example>();
  const prerequisites = new Map<string, Example>();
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
      const example = { row, name: entry.slice(0, split), reason: summary };
      if (!examples.has(summary)) examples.set(summary, example);
      if (needsCodeChange(reason) && !prerequisites.has(summary)) {
        const complete = !summary.endsWith("…") && needsCodeChange(summary);
        prerequisites.set(summary, {
          ...example,
          reason: complete ? summary : "Adding this hint requires changing code first.",
        });
      }
    }
  }
  const best = (items: Map<string, Example>) =>
    [...items.values()].sort((a, b) => relevance(b.reason) - relevance(a.reason)).slice(0, 3);
  return { deliberate, unexplained, selected: best(examples), prerequisites: best(prerequisites) };
}
