import type { MorningFacts } from "./morning-facts.ts";
import { certificate, type Ink } from "./morning-format.ts";
import type { Row } from "./morning-rows.ts";

function comparison(row: Row, ink: Ink) {
  const change = `${ink.pull(row)} in ${ink.code(row.library)}`;
  if (row.rechecked)
    return `We could not check ${change} at first. A later check showed the merged files matched the version the Witness checked.`;
  if (row.tree === "unverified")
    return `${change} merged. We have not yet confirmed that the merged files match the version the Witness checked.`;
  const moved = `${change} merged after the base branch changed.`;
  if (!row.certificate) return `${moved} The Witness could not confirm that only hints changed.`;
  const proof = ink.link("Witness", certificate(row.certificate));
  return `${moved} The ${proof} checked the merge against its new base and confirmed that only hints changed.`;
}
function secondTry(row: Row, ink: Ink) {
  const first = `An error on our side interrupted work on ${ink.code(row.file)} in ${ink.code(row.library)}.`;
  if (row.merged) return `${first} On the second try we merged ${ink.pull(row)}.`;
  if (row.crewError) return `${first} The second try also failed. We left the change out.`;
  if (row.waiting) return `${first} On the second try we left the change for review.`;
  return `${first} We made a second try.`;
}
function rowRecoveries(row: Row, ink: Ink, add: (kind: string, line: string) => void) {
  if (row.tree === "moved") add(row.certificate ? "verified" : "failed", comparison(row, ink));
  if (row.tree === "unverified" || row.rechecked)
    add(row.rechecked ? "matched" : "pending", comparison(row, ink));
  if (row.crewRetry) add(row.crewError ? "failed retry" : "retry", secondTry(row, ink));
}
// Give each outcome room on the short page. The ledger lists every change.
export function recoveryLines(facts: MorningFacts, ink: Ink, compact = false) {
  const seen = new Set<string>();
  const lines: string[] = [];
  let more = 0;
  function add(kind: string, line: string) {
    if (compact && seen.has(kind)) more++;
    else lines.push(line);
    seen.add(kind);
  }
  for (const lib of facts.libraries) {
    if (lib.stopped)
      add("stop", `We stopped work on ${ink.code(lib.name)} because we could not verify a merge.`);
    for (const row of lib.rows) rowRecoveries(row, ink, add);
  }
  if (more) lines.push(ink.link(`${more} more in the ledger`, "ledger.md#shift-record"));
  return lines;
}
