import type { reporterOffer } from "./morning-brief.ts";
import type { MorningFacts } from "./morning-facts.ts";

export { reporterOffer } from "./morning-brief.ts";

export type Handover = { note: string; catch: string; author: "Reporter" | "fallback" };
export const sampleNotes = [
  "I’d try an empty jar in `marmalade.pack` before relying on its return type. The tests never went down that path. The rest can wait until after coffee.",
  "Read `marmalade.label` before changing the recipe. The code reads its own annotations. The hint can wait.",
];
type Offer = ReturnType<typeof reporterOffer>;
const numeric = /[+−-]?\p{N}+(?:[.,]\p{N}+)*/gu;
const pullPattern = /(?:#|\bPR|pull request)\s*(\d+)/gi;
const code = /`([^`]*)`/g;
function unoffered(note: string, offer: Offer) {
  const facts = [...offer.sentences, ...offer.catches.map((c) => c.text)].join(" ");
  const names = new Set([...facts.matchAll(code)].map((m) => m[1]));
  for (const match of note.matchAll(code))
    if (!names.has(match[1]))
      return "Use a backticked name from tonight’s facts or describe the work in plain words.";
  if (note.split("`").length % 2 === 0) return "Close each name with a backtick.";
  const pulls = new Set([...facts.matchAll(/#(\d+)/g)].map((m) => m[1]));
  if (/#(?!\d+\b(?!\.\d))/.test(note))
    return "Use # followed by a pull request number from tonight.";
  for (const [, n] of note.matchAll(pullPattern))
    if (!pulls.has(n)) return "Use a pull request number from tonight or name the file instead.";
  const withoutRefs = (s: string) => digits(s.replaceAll(code, "").replaceAll(pullPattern, ""));
  const numbers = new Set(withoutRefs(facts).match(numeric));
  for (const n of withoutRefs(note).match(numeric) ?? [])
    if (!numbers.has(n)) return "Use a number from the facts or leave the count on the page.";
  return null;
}
function unsafe(note: string) {
  const text = note.replaceAll(code, "name");
  return (
    /[!<>[\]@\\\r\n]|\/\/|\b(?:mailto|data|javascript):/i.test(note) ||
    /\b[\w-]+\.[a-z]{2,}\b/i.test(text) ||
    /\b(?:excellent|brilliant|fantastic|flawless|impressive|amazing|great job|well done)\b/i.test(
      note,
    )
  );
}
const machinery =
  /\b(?:catch[ _-]*ids?|offered|omitted|unseen|red|parked|batch(?:es)?|attempts?|gates?)\b/i;
const smallNumbers =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const words = new RegExp(`\\b(${smallNumbers.join("|")})\\b`, "gi");
function digits(text: string) {
  return text.replaceAll(words, (word) => String(smallNumbers.indexOf(word.toLowerCase())));
}
function voice(note: string) {
  const plain = note.replaceAll(code, "name").toLowerCase();
  for (const sample of sampleNotes) {
    const sentences = sample.replaceAll(code, "name").toLowerCase().split(". ");
    if (sentences.some((s) => plain.includes(s.replace(/\.$/, ""))))
      return "Write in your own words about tonight, not the examples.";
  }
  if (/\btokens?\b/i.test(note))
    return "Leave out the word ‘token’. Describe the value the function returns or the input to test instead.";
  if (
    machinery.test(note) ||
    /\d+\s+(?:\w+\s+){0,2}decisions?\b|\bdecisions?\s+\d+/.test(digits(plain))
  )
    return "Describe what blocked a change and what the maintainer can do instead of using internal labels.";
  if (/[:;]/.test(plain))
    return "Replace colons and semicolons with full stops. Write three or four short sentences.";
  if (/\b(?:thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)\b/.test(plain))
    return "Leave the counts on the page or use digits from tonight’s facts.";
  const numbers = digits(plain).match(numeric)?.length ?? 0;
  if (numbers > 2)
    return "Leave the counts on the page. Use at most two numbers including pull requests.";
  return null;
}
export function validateNote(offer: Offer, note: unknown, pick?: unknown): string | null {
  if (typeof note !== "string" || !note.trim() || note.trim().split(/\s+/).length > 70)
    return "Write a note of at most 70 words.";
  const invalid = voice(note) ?? unoffered(note, offer);
  if (invalid) return invalid;
  if (unsafe(note)) return "Write plain text without links, markup, praise or exclamation marks.";
  const sentences = note.trim().match(/[.?]+(?=\s|$)/g)?.length ?? 0;
  if (sentences < 3 || sentences > 4 || !/[.?]$/.test(note.trim()))
    return "Write three or four complete sentences.";
  if (!offer.catches.length)
    return pick === undefined || pick === "" ? null : "Send only the note.";
  return offer.catches.some((c) => c.id === pick)
    ? null
    : "Choose one identifier from the separate list of findings.";
}
export function plainHandover(facts: MorningFacts): Handover {
  const { totals: t, time } = facts;
  const first = time.end ? "The shift has ended." : "The shift is still running.";
  const changes = t.merged
    ? "The ledger links the merged changes to their checks."
    : "Nothing merged.";
  const next = t.decisions ? "Start with the choices below." : "Nothing is waiting for review.";
  return {
    note: `${first} ${changes} ${next}`,
    catch: facts.catches[0]?.id ?? "",
    author: "fallback",
  };
}
