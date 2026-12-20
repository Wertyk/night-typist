import { expect, it } from "vitest";
import { morningFacts, reporterOffer, validateNote } from "../src/index.ts";
import { change } from "./morning-fixture.ts";

const batches = [change(6, "parse", false)];
const offer = reporterOffer(morningFacts([{ name: "demo", batches }], [], "UTC"));
function check(note: string) {
  return validateNote(offer, { start: offer.starts[0]?.id, note });
}

it.each([
  ["digits", "9", " cases", "Use a number from the chosen start"],
  ["punctuation inside a word", "?", "here", null],
  ["hyphenated text", "x-", "here", null],
] as const)(
  "checks a 100000 character note with a long run of %s within 50 ms",
  (_, fill, end, problem) => {
    const suffix = `${end}. Compare the result.`;
    const note = "Check `parse`. Try ".padEnd(100_000 - suffix.length, fill) + suffix;
    const start = performance.now();
    const result = check(note);
    const elapsed = performance.now() - start;
    if (problem) expect(result).toContain(problem);
    else expect(result).toBeNull();
    expect(elapsed).toBeLessThan(50);
  },
);

it("rejects links in prose but keeps punctuation runs as single sentence endings", () => {
  expect(check("Check `parse`... Try this?? Compare the result.")).toBeNull();
  expect(check("Check `parse`. Try my-site.test. Compare the result.")).toContain("without links");
});

it.each([
  "It misbehaves",
  "It looks buggy",
  "The code was finally fixed",
  "It changes the actual outputs",
  "Logic has now changed",
  "Check before merging",
  "It went in without a hint",
  "A test verified it",
])("rejects a merged claim: %s", (claim) => {
  expect(check(`Check \`parse\`. ${claim}. Compare the result.`)).toContain(
    "Only ask how to check",
  );
});

it.each([
  "Check the debugger",
  "Fix the test for the code",
  "The output, if changed, needs a test",
  "Try it without a sample hint",
  "Compare the results with the code",
])("respects word, punctuation and distance boundaries: %s", (sentence) => {
  expect(check(`Check \`parse\`. ${sentence}. Compare the result.`)).toBeNull();
});

it.each(["one more open decision", "2\thuman decisions", "decisions 3"])(
  "rejects decision counts before checking offered numbers: %s",
  (count) => {
    expect(check(`Check \`parse\`. We have ${count}. Compare the result.`)).toContain(
      "internal labels",
    );
  },
);
