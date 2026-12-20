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
function unlistedNumber(note: string, place: Start) {
  const withoutRefs = (s: string) => digits(s.replaceAll(code, "")).replaceAll(pullPattern, "");
  const numbers = new Set(withoutRefs(place.text).match(numeric));
  return withoutRefs(note)
    .match(numeric)
    ?.some((n) => !numbers.has(n));
}
function unoffered(note: string, place: Start, offer: Offer) {
  if (note.split("`").length % 2 === 0) return "Close each name with a backtick.";
  const allowed = names(place.text);
  const used = names(note);
  if ([...used].some((name) => !allowed.has(name)))
    return "Use only backticked names from the chosen start.";
  const plain = note.replaceAll(code, " ");
  const otherNames = names([...offer.starts, ...offer.catches].map((s) => s.text).join(" "));
  for (const word of plain.match(/\w+/g) ?? [])
    if (word.includes("_") || (otherNames.has(word) && !allowed.has(word)))
      return "Use only the chosen start. Put exact names in backticks.";
  if (/#(?!\d+\b(?!\.\d))/.test(note)) return "Use # followed by a pull request number.";
  const pulls = [...digits(plain).matchAll(pullPattern)];
  if (pulls.some(([, n]) => n !== String(place.pull)))
    return "Use only the pull request from the chosen start.";
  if (unlistedNumber(note, place))
    return "Use a number from the chosen start or leave the count on the page.";
  if (!place.subjects.some((n) => used.has(n)) && !(place.state === "waiting" && pulls.length))
    return "Name the chosen function or file in backticks, or use its waiting pull request number.";
  return null;
}
// Only fixed prose belongs in these lists. Match whole words unless the rule
// explicitly supplies a stem (e.g. "break" also covers "breaking").
function mentions(phrases: string[], stems: string[] = []) {
  const patterns = [
    ...phrases.map((phrase) => new RegExp(String.raw`\b${phrase}\b`, "i")),
    ...stems.map((stem) => new RegExp(String.raw`\b${stem}`, "i")),
  ];
  return (text: string) => patterns.some((pattern) => pattern.test(text));
}
const praise = mentions([
  "excellent",
  "brilliant",
  "fantastic",
  "flawless",
  "impressive",
  "amazing",
  "great job",
  "well done",
]);
// Start only at the beginning of a possible host label, not at every hyphen.
const domain = /(?:^|[^\w-])-*\w[\w-]*\.[a-z]{2,}\b/i;
function unsafe(note: string) {
  const text = note.replaceAll(code, "name");
  return (
    /[!<>[\]@\\\r\n]|\/\/|\b(?:mailto|data|javascript):/i.test(note) ||
    domain.test(text) ||
    praise(note)
  );
}
const machinery = mentions([
  "offered",
  "omitted",
  "unseen",
  "red",
  "parked",
  "batch",
  "batches",
  "attempt",
  "attempts",
  "gate",
  "gates",
]);
const largeNumbers = mentions([
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
  "hundred",
  "thousand",
  "million",
]);
const smallNumbers =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const numberWords = new RegExp(String.raw`\b(?:${smallNumbers.join("|")})\b`, "gi");
function digits(text: string) {
  return text.replaceAll(numberWords, (word) => String(smallNumbers.indexOf(word.toLowerCase())));
}
function decisionCount(text: string) {
  // Only the digit next to the space matters, even for a long number.
  return /\d\s+(?:\w+\s+){0,2}decisions?\b/.test(text) || /\bdecisions?\s+\d/.test(text);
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
  const counted = digits(plain);
  if (machinery(note) || /\bcatch[ _-]*ids?\b/i.test(note) || decisionCount(counted))
    return "Describe what blocked a change and what the maintainer can do instead of using internal labels.";
  if (/[:;]/.test(plain))
    return "Replace colons and semicolons with full stops. Write three or four short sentences.";
  if (largeNumbers(plain))
    return "Leave the counts on the page or use digits from tonight’s facts.";
  const numbers = counted.match(numeric)?.length ?? 0;
  if (numbers > 2)
    return "Leave the counts on the page. Use at most two numbers including pull requests.";
  return null;
}
// Check prose, not names such as `Parser.break_line`. A suggestion or a question
// about a regression is just as misleading here as a direct assertion.
const behaviour = mentions(
  ["bug", "bugs", "buggy"],
  ["behav", "misbehav", "break", "broke", "fail", "crash", "unsafe", "regress", "differ"],
);
const wrongState = mentions(
  [
    "merge it",
    "merge this",
    "merge the",
    "waiting for review",
    "unmerged",
    "no hint",
    "no hints",
    "without hint",
    "without hints",
    "without a hint",
    "without a hints",
    "test covered",
    "tests covered",
    "test confirmed",
    "tests confirmed",
    "test verified",
    "tests verified",
  ],
  ["before merg"],
);
const changeTargets = new Set(["code", "logic", "result", "results", "output", "outputs"]);
function claimsChange(first: string, last: string) {
  if (first.startsWith("fix")) return last === "code";
  if (first === "code" && last.startsWith("fix")) return true;
  if (first.startsWith("chang"))
    return last === "how" || last === "what" || changeTargets.has(last);
  return changeTargets.has(first) && last === "changed";
}
function codeChange(text: string) {
  // Allow up to two intervening words, but never cross punctuation.
  for (const [phrase] of text.matchAll(/\b\w+(?: \w+)+/g)) {
    const words = phrase.toLowerCase().split(" ");
    if (
      words.some((first, i) => words.slice(i + 1, i + 4).some((last) => claimsChange(first, last)))
    )
      return true;
  }
  return false;
}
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
  if (behaviour(text) || codeChange(text) || wrongState(text) || text.match(notMerged))
    return "Only ask how to check the hint against actual values.";
  return null;
}
function checkNote(offer: Offer, place: Start, note: unknown) {
  if (typeof note !== "string" || !note.trim() || note.trim().split(/\s+/).length > 70)
    return "Write a note of at most 70 words.";
  const invalid = voice(note) ?? contradicts(note, place) ?? unoffered(note, place, offer);
  if (invalid) return invalid;
  if (unsafe(note)) return "Write plain text without links, markup, praise or exclamation marks.";
  // Only the final mark of a punctuation run can end a sentence.
  const sentences = note.match(/[.?](?=\s|$)/g)?.length ?? 0;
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
