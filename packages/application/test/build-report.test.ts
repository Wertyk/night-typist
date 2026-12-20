import { describe, expect, it } from "vitest";
import type { StoredBatch } from "../src/index.ts";
import { buildReport, renderReport } from "../src/index.ts";
import { FakeBatchStore, FakeJournal, makeCertificate, SHA } from "./fakes/index.ts";

function batch(
  state: StoredBatch["state"],
  batchId: string,
  extra: Partial<StoredBatch> = {},
): StoredBatch {
  const head = SHA(1);
  return {
    batchId,
    file: `lib/${batchId}.py`,
    functions: [{ qualname: "f", line: 4, annotated: false, complexity: 3 }],
    state,
    attempts:
      state === "rejected"
        ? [
            {
              number: 1,
              tokensUsed: 0,
              baseSha: SHA(0),
              headSha: head,
              certificate: null,
              reason: "Typist changed nothing",
            },
          ]
        : state === "merged"
          ? [
              {
                number: 1,
                tokensUsed: 45,
                baseSha: SHA(0),
                headSha: head,
                certificate: makeCertificate("certified", head),
                reason: null,
              },
            ]
          : [],
    pullRequest:
      state === "merged"
        ? {
            url: "https://forge.example/pr/1",
            number: 1,
            state: "open",
            baseSha: SHA(0),
            headSha: head,
          }
        : null,
    decision: null,
    note: null,
    ...extra,
  };
}

describe("buildReport", () => {
  it("reports a merge with pull request, commit and certificate evidence", async () => {
    const store = new FakeBatchStore();
    store.seed(batch("merged", "mod-aaa11111"));
    const journal = new FakeJournal();
    const report = await buildReport({ store, journal });

    expect(report.numbers).toEqual({
      batches: 1,
      merged: 1,
      parked: 0,
      attempts: 1,
      tokensUsed: 45,
      typed: 1,
    });
    expect(report.merged[0]?.evidence).toMatchObject({
      pullRequest: "https://forge.example/pr/1",
      commit: SHA(1),
      certificate: SHA(1),
    });
  });

  it("shows per-library input, cached and output including retries and a deferred gate exactly once", async () => {
    const store = new FakeBatchStore();
    const prior = batch("merged", "prior");
    const attempt = prior.attempts[0];
    if (!attempt) throw new Error("missing attempt");
    const first = { ...attempt, usage: { input: 50, cached: 15, output: 10 } };
    store.seed({ ...prior, attempts: [first] });
    store.seed(
      batch("planned", "blind", {
        attempts: [first],
        pendingGate: {
          ...attempt,
          number: 2,
          tokensUsed: 4,
          usage: { input: 7, cached: 5, output: 2 },
        },
      }),
    );
    const report = await buildReport({ store, journal: new FakeJournal() });
    expect(report.numbers).toMatchObject({
      attempts: 2,
      tokensUsed: 94,
      usage: { input: 107, cached: 35, output: 22 },
    });
    for (const text of [
      "Input tokens: 107",
      "Cached input tokens: 35",
      "Output tokens: 22",
      "Tokens used: 94",
    ])
      expect(renderReport(report)).toContain(text);
  });

  it("counts only requested, actually annotated functions and lists omissions", async () => {
    const store = new FakeBatchStore();
    const b = batch("merged", "mod");
    const a = b.attempts[0];
    if (!a?.certificate) throw new Error();
    const fn = { qualname: "C.g", line: 8, annotated: false, complexity: 2 };
    store.seed({
      ...b,
      functions: [...b.functions, fn, { ...fn, qualname: "missing" }],
      attempts: [
        {
          ...a,
          omissions: { "C.g": "would require changing code" },
          certificate: {
            ...a.certificate,
            functions: [
              ...a.certificate.functions,
              { ...fn, witnessed: true },
              { ...fn, qualname: "old", annotated: true, witnessed: true },
            ],
          },
        },
      ],
    });
    const report = await buildReport({ store, journal: new FakeJournal() });
    expect(report.numbers.typed).toBe(1);
    for (const term of ["Functions typed: 1", "C.g", "missing", "would require changing code"])
      expect(renderReport(report)).toContain(term);
  });
  it("is honest about a night with no merges", async () => {
    const store = new FakeBatchStore();
    store.seed(batch("rejected", "mod-aaa11111"));
    store.seed(batch("parked", "mod-bbb22222", { note: "reads_annotations" }));
    const journal = new FakeJournal();
    const report = await buildReport({ store, journal });

    expect(report.merged).toEqual([]);
    expect(report.numbers.merged).toBe(0);
    expect(report.wentWrong).toHaveLength(1);
    expect(report.needsDecision).toHaveLength(1);
  });

  it("collects resume markers for the crashes and resumes section", async () => {
    const store = new FakeBatchStore();
    const journal = new FakeJournal();
    journal.events.push({
      type: "shift",
      batch: null,
      attempt: null,
      step: "resume",
      outcome: "resumed",
      evidence: { shiftId: "shift-1" },
    });
    const report = await buildReport({ store, journal });
    expect(report.crashesAndResumes).toEqual([
      { text: "resumed", evidence: { shiftId: "shift-1" } },
    ]);
  });

  it.each(["token_budget", "shift_end", "completed"])(
    "reports the recorded end reason %s",
    async (reason) => {
      const journal = new FakeJournal();
      await journal.append({
        type: "shift",
        step: "end_shift",
        outcome: reason,
        batch: null,
        attempt: null,
        evidence: {},
      });
      const report = await buildReport({ store: new FakeBatchStore(), journal });
      expect(report.endReason).toBe(reason);
      expect(renderReport(report)).toContain(`Shift ended: ${reason}`);
    },
  );

  it("renders the data to Markdown without inventing evidence", () => {
    const markdown = renderReport({
      endReason: null,
      merged: [
        {
          text: "Merged lib/a.py",
          evidence: {
            pullRequest: "https://forge.example/pr/1",
            commit: SHA(1),
            certificate: SHA(1),
          },
        },
      ],
      needsDecision: [],
      wentWrong: [],
      crashesAndResumes: [],
      numbers: { batches: 1, merged: 1, parked: 0, attempts: 1, tokensUsed: 45 },
    });
    expect(markdown).toContain("# Night shift report");
    expect(markdown).toContain("- Merged: 1");
    expect(markdown).toContain("Merged lib/a.py");
    expect(markdown).toContain("pullRequest: https://forge.example/pr/1");
  });
});
