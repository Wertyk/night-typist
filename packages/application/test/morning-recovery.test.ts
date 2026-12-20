import { expect, it } from "vitest";
import { morningFacts, renderMorning, reporterOffer, type StoredBatch } from "../src/index.ts";
import { SHA } from "./fakes/index.ts";
import { change, entry, red, retry } from "./morning-fixture.ts";

const b = change(8, "parse", false);
const target = "parser";
const parent = SHA(90);
const mergeReceipt = SHA(91);
const moved = { ...b.pullRequest, tree: "moved" as const, parent, mergeReceipt };
const verification = {
  ...b.attempts[0].certificate,
  baseSha: parent,
  headSha: mergeReceipt,
  anyCount: 4,
  functions: [{ ...b.functions[0], annotated: true, witnessed: true }],
};
function event(step: string, outcome: string, type = "batch") {
  return { ...entry(1, step, outcome, { target }), batch: b.batchId, type };
}
const pending = event("merge", "merge_tree_unverified", "error");
const advanced = event("merge", "merged_on_moved_base", "error");
const stopped = entry(2, "end_shift", "library_stopped", { target });
const end = entry(3, "end_shift", "complete");
function report(batch: StoredBatch, events: ReturnType<typeof entry>[]) {
  const facts = morningFacts([{ name: target, batches: [batch] }], [...events, end], "UTC");
  const { markdown, html, ledger } = renderMorning(facts);
  for (const page of [markdown, html])
    expect(page).not.toMatch(
      /merged_on_moved_base|merge_tree_unverified|library_stopped|unexpected_park/,
    );
  return { facts, pages: [markdown, html], ledger };
}

it("uses the proof against the new parent, not the original proposal or an earlier pending check", () => {
  const { facts, pages, ledger } = report({ ...b, pullRequest: { ...moved, verification } }, [
    pending,
    advanced,
  ]);
  expect(facts.totals).toMatchObject({ merged: 1, typed: 1, seen: 1, proven: 1, any: 4 });
  for (const page of [...pages, ledger]) {
    expect(page).toMatch(/#8.*base branch.*changed.*Witness.*confirmed/i);
    expect(page).toContain(`certificates/${mergeReceipt}.json`);
    expect(page).not.toMatch(/still.*check|stopped work|not yet verified/i);
  }
});

it.each([
  "witness_error" as const,
  { ...verification, baseSha: SHA(0) },
  { ...verification, verdict: "rejected" as const },
])("never vouches for a merge on a changed base without matching proof (%j)", (proof) => {
  const { facts, pages, ledger } = report(
    { ...retry(b), pullRequest: { ...moved, verification: proof } },
    [advanced, stopped],
  );
  expect(facts.totals).toMatchObject({ merged: 1, typed: 0, proven: 0, any: 0, checked: 0 });
  expect(JSON.stringify(reporterOffer(facts))).not.toMatch(/proven|was clean/);
  for (const page of [...pages, ledger]) {
    expect(page).toMatch(/#8.*base branch.*changed.*could not confirm/i);
    expect(page).toMatch(/stopped work on .*parser/i);
    expect(page).not.toContain(`certificates/${b.pullRequest.headSha}.json`);
  }
});

it("describes a pending comparison without claiming certification, a moved base or a stop", () => {
  const { facts, pages } = report(
    { ...b, pullRequest: { ...b.pullRequest, tree: "unverified", mergeReceipt } },
    [pending],
  );
  expect(facts.totals).toMatchObject({ merged: 1, typed: 0, proven: 0, checked: 0 });
  expect(reporterOffer(facts).starts).toEqual([]);
  for (const page of pages) {
    expect(page).toMatch(/#8.*not yet.*match/i);
    expect(page).not.toMatch(/stopped work|base branch.*changed|No failures recorded/);
  }
  const checked = report({ ...b, pullRequest: { ...b.pullRequest, tree: "certified" } }, [pending]);
  expect(checked.facts.totals.proven).toBe(1);
  expect(checked.pages[0]).not.toMatch(/not yet|pending/);
  expect(checked.pages[0]).toMatch(/later.*matched/);
});

it("does not fall back to the proposal when rebuilding from the public log alone", () => {
  const { headSha, url } = b.pullRequest;
  const certificates = new Map([[headSha, b.attempts[0].certificate]]);
  const sources = [{ name: target, batches: [], archive: { certificates } }];
  const record = {
    ...event("record", "merged"),
    evidence: { target, headSha, pullRequest: url, file: b.file },
  };
  const events: ReturnType<typeof entry>[] = [pending, record];
  const facts = () => morningFacts(sources, events, "UTC");
  expect(facts().totals.proven).toBe(0);
  events.push({ ...advanced, evidence: { target, headSha, merge: mergeReceipt, parent } });
  expect(facts().totals.proven).toBe(0);
  certificates.set(mergeReceipt, verification);
  expect(facts().totals.proven).toBe(1);
  expect(renderMorning(facts()).markdown).toContain(`certificates/${mergeReceipt}.json`);
});

const error = event("unexpected", "internal failure", "error");
const park = event("park", "parked");
const retried = event("retry", "unexpected_park");
it("explains the crew's second try once, even when it reused the first edit", () => {
  const { pages, ledger } = report(b, [error, park, retried]);
  for (const page of [...pages, ledger])
    expect(page).toMatch(/our side.*part_8.py.*second try.*merged/i);
  for (const page of pages)
    expect(page).not.toMatch(/internal failure|tried again|Something went wrong/);
  expect(ledger).toContain("internal failure");
});
it("distinguishes a second crew failure from a real review decision on the second try", () => {
  const failed = report({ ...b, state: "parked", pullRequest: null }, [
    error,
    park,
    retried,
    error,
    park,
  ]);
  expect(failed.facts.totals.decisions).toBe(0);
  for (const page of failed.pages) {
    expect(page).toMatch(/second try.*failed/i);
    expect(page).not.toMatch(/can be tried again|internal failure/);
  }
  const review = report(red(8, true), [error, park, retried, park]);
  expect(review.facts.totals).toMatchObject({ waiting: 1, decisions: 1 });
  expect(review.pages[0]).toMatch(/second try.*review/i);
});
it("shows every kind of recovery together without publishing the detail of every retry", () => {
  const batches: StoredBatch[] = [
    { ...b, pullRequest: { ...moved, verification: "witness_error" } },
    { ...change(9), pullRequest: { ...change(9).pullRequest, tree: "unverified" } },
    ...Array.from({ length: 10 }, (_, i) => change(i + 10)),
  ];
  const events = batches.slice(2).map(({ batchId }) => ({ ...retried, batch: batchId }));
  const facts = morningFacts([{ name: target, batches }], [...events, stopped, end], "UTC");
  const { markdown, html, ledger } = renderMorning(facts);
  for (const page of [markdown, html]) {
    expect(page).toMatch(/stopped work on .*parser/);
    expect(page).toContain("base branch changed");
    expect(page).toContain("not yet");
    expect(page).toMatch(/second try.*merged/);
    expect(page).not.toContain("part_19.py");
  }
  expect(ledger.match(/second try/g)).toHaveLength(10);
});
it("keeps deferred housekeeping in the ledger only, including shift-wide scratch space", () => {
  const { pages, ledger } = report(b, [
    entry(1, "cleanup", "deferred", { detail: "home-abc123: ENOTEMPTY", target }),
    entry(1, "cleanup", "deferred", { detail: ".doctor-def123: busy" }),
  ]);
  for (const page of pages) {
    expect(page).toContain("No failures recorded");
    expect(page).not.toMatch(/folder|cleanup|ENOTEMPTY|def123/);
  }
  expect(ledger).toMatch(/temporary folder.*home-abc123: ENOTEMPTY/i);
  expect(ledger).toContain(".doctor-def123: busy");
});
