import { plainNote, type reporterOffer } from "./morning-brief.ts";
import type { MorningFacts } from "./morning-facts.ts";

export { reporterOffer } from "./morning-brief.ts";

export type Handover = { note: string; catch: string; author: "Reporter" | "fallback" };
export const sampleNotes = [
  "I’d try an empty jar in `marmalade.pack` before relying on its return type. The tests never went down that path. The rest can wait until after coffee.",
  "Read `marmalade.label` before changing the recipe. The code reads its own annotations. The hint can wait.",
];
type Offer = ReturnType<typeof reporterOffer>;
type Start = Offer["starts"][number];
type Submission = { start: unknown; note: unknown; catch?: unknown };
const numeric = /[+−-]?\p{N}+(?:[.,]\p{N}+)*/gu;
const pullPattern = /(?:#|\bPR|pull request)\s*(\d+)/gi;
const code = /`([^`]*)`/g;
function names(text: string) {
  return new Set([...text.matchAll(code)].map((m) => m[1]));
}
function unoffered(note: string, place: Start, offer: Offer) {
  if (note.split("`").length % 2 === 0) return "Close each name with a backtick.";
  const allowed = names(place.text);
  const used = names(note);
  for (const name of used)
    if (!allowed.has(name)) return "Use only backticked names from the chosen start.";
  const plain = note.replaceAll(code, " ");
  const otherNames = names([...offer.starts, ...offer.catches].map((s) => s.text).join(" "));
  for (const word of plain.match(/\w+/g) ?? [])
    if (word.includes("_") || (otherNames.has(word) && !allowed.has(word)))
      return "Use only the chosen start. Put exact names in backticks.";
  if (/#(?!\d+\b(?!\.\d))/.test(note)) return "Use # followed by a pull request number.";
  const pulls = [...digits(plain).matchAll(pullPattern)];
  if (pulls.some(([, n]) => n !== String(place.pull)))
    return "Use only the pull request from the chosen start.";
  const withoutRefs = (s: string) => digits(s.replaceAll(code, "")).replaceAll(pullPattern, "");
  const numbers = new Set(withoutRefs(place.text).match(numeric));
  for (const n of withoutRefs(note).match(numeric) ?? [])
    if (!numbers.has(n))
      return "Use a number from the chosen start or leave the count on the page.";
  if (!place.subjects.some((n) => used.has(n)) && !(place.state === "waiting" && pulls.length))
    return "Name the chosen function or file in backticks, or use its waiting pull request number.";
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
// Check prose, not names such as `Parser.break_line`. A suggestion or a question
// about a regression is just as misleading here as a direct assertion.
const behaviour =
  /\b(?:(?:mis)?behav\w*|break\w*|broke\w*|fail\w*|crash\w*|unsafe\w*|regress\w*|bugs?|buggy|differ\w*)\b/i;
const codeChange =
  /\b(?:fix\w* (?:\w+ ){0,2}code|code (?:\w+ ){0,2}fix\w*|chang\w* (?:\w+ ){0,2}(?:how|what|code|logic|results?|outputs?)|(?:code|logic|results?|outputs?) (?:\w+ ){0,2}changed)\b/i;
const notMerged = /(?:\bnot|n['’]t) (?:yet |been )?merged\b/gi;
function reviewProblem(note: string, text: string, place: Start) {
  if (/\b(?:merged|went in|landed|shipped)\b/i.test(text.replaceAll(notMerged, "")))
    return "Do not describe this work as merged.";
  if (/\b(?:no tests? (?:called|ran|covered)|untested|tests? (?:never|did not) call)\b/i.test(text))
    return "Do not claim missing test coverage for this start.";
  if (place.issueCount === 1 && /\b(?:issues|warnings|findings|problems)\b/i.test(text))
    return "There is a single issue here. Use the singular.";
  if (place.cause === "debt" && /\bnew (?:issues?|warnings?|findings?|problems?)\b/i.test(text))
    return "The issue predates the hints.";
  const called = /\b(?:call(?:s|ing)?|callers of) `([^`]+)`/i.exec(note)?.[1];
  if (called && place.text.includes(`parameter \`${called}\``))
    return "A parameter is not a function. Review the calls that pass it.";
  return null;
}
function contradicts(note: string, place: Start) {
  const text = note.replaceAll(code, "name").replaceAll(/\s+/g, " ");
  if (/\b(?:first|previous|earlier|second) (?:try|version|revision)\b/i.test(text))
    return "Leave earlier versions in the separate finding. Describe only what is open now.";
  if (/\bSonarQube\b/i.test(text) && !place.text.includes("SonarQube"))
    return "Leave out other findings. Use only the reason given here.";
  if (place.state !== "merged") return reviewProblem(note, text, place);
  const wrongState =
    /\b(?:before merg\w*|merge (?:it|this|the)|waiting for review|unmerged|no hints?|without (?:a )?hints?|tests? (?:covered|confirmed|verified))\b/i;
  if (
    behaviour.test(text) ||
    codeChange.test(text) ||
    wrongState.test(text) ||
    text.match(notMerged)
  )
    return "Only ask how to check the hint against actual values.";
  return null;
}
function checkNote(offer: Offer, place: Start, note: unknown) {
  if (typeof note !== "string" || !note.trim() || note.trim().split(/\s+/).length > 70)
    return "Write a note of at most 70 words.";
  const invalid = voice(note) ?? contradicts(note, place) ?? unoffered(note, place, offer);
  if (invalid) return invalid;
  if (unsafe(note)) return "Write plain text without links, markup, praise or exclamation marks.";
  const sentences = note.trim().match(/[.?]+(?=\s|$)/g)?.length ?? 0;
  if (sentences < 3 || sentences > 4 || !/[.?]$/.test(note.trim()))
    return "Write three or four complete sentences.";
  return null;
}
export function validateNote(
  offer: Offer,
  { start, note, catch: pick }: Submission,
): string | null {
  const place = offer.starts.find((s) => s.id === start);
  const actual = place ?? offer.starts[0];
  const state = actual
    ? `${actual.id}: ${actual.text}`
    : `No start needs a person. Send start "none" and this exact note: ${offer.noStart}`;
  if (place) {
    const problem = checkNote(offer, place, note);
    if (problem) return `${problem} ${state}`;
  } else if (start !== "none" || !offer.noStart || note !== offer.noStart) {
    return `Choose a valid start id. ${state}`;
  }
  if (!offer.catches.length)
    return pick === undefined || pick === "" ? null : `Send only start and note. ${state}`;
  return offer.catches.some((c) => c.id === pick)
    ? null
    : `Choose one identifier from the separate list of findings. ${state}`;
}
export function plainHandover(facts: MorningFacts): Handover {
  return {
    note: plainNote(facts),
    catch: facts.catches[0]?.id ?? "",
    author: "fallback",
  };
}
