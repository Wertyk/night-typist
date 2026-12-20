import type { GateResult, Survey } from "@night-typist/domain";
import { describe, expect, it } from "vitest";
import { buildReport, mergeBatch, planShift, renderReport } from "../src/index.ts";
import {
  FakeBatchStore,
  FakeForge,
  FakeJournal,
  FakeLedger,
  FakeSurveyor,
  FixedClock,
  fakeCrew,
  makeCertificate,
  plannedBatch,
  SHA,
  Sha256Hasher,
} from "./fakes/index.ts";

const BATCH = "mod-abc12345";
const FILE = "lib/thing.py";

function gate(): GateResult {
  return { status: "passed", headSha: SHA(1), oldIssues: [], newIssues: [] };
}

describe("mergeBatch replay", () => {
  it("returns the existing merge instead of merging twice after a crash", async () => {
    const store = new FakeBatchStore();
    const forge = new FakeForge();
    const ledger = new FakeLedger();
    const journal = new FakeJournal();
    store.seed(
      plannedBatch({
        batchId: BATCH,
        file: FILE,
        state: "published",
        decision: { kind: "merge" },
        attempts: [
          {
            gate: gate(),
            decision: { kind: "merge" },
            number: 1,
            tokensUsed: 0,
            baseSha: SHA(0),
            headSha: SHA(1),
            certificate: makeCertificate("certified", SHA(1)),
            reason: null,
          },
        ],
        pullRequest: {
          url: "https://forge.example/pr/1",
          number: 1,
          state: "open",
          baseSha: SHA(0),
          headSha: SHA(1),
        },
      }),
    );
    // The merge already happened in the forge before the crash; the store still says published.
    forge.prs.set(`nt/${BATCH}`, {
      url: "https://forge.example/pr/1",
      number: 1,
      state: "merged",
      baseSha: SHA(0),
      headSha: SHA(1),
    });

    forge.baseHead = SHA(99);
    const result = await mergeBatch(
      { ...fakeCrew(), store, forge, ledger, journal },
      { batchId: BATCH, attempt: 1 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.receipt).toBe("already merged");
    expect(result.value.batch.state).toBe("merged");
    expect(forge.merged).toEqual([]);
  });
});

describe("planShift parking", () => {
  it("stores runtime-reading files as parked batches", async () => {
    const survey: Survey = {
      sha: SHA(0),
      files: [
        {
          path: "lib/reader.py",
          contentHash: "abc",
          readsAnnotations: true,
          functions: [{ qualname: "g", line: 2, annotated: false, complexity: 1 }],
        },
      ],
    };
    const store = new FakeBatchStore();
    const journal = new FakeJournal();
    const result = await planShift(
      {
        surveyor: new FakeSurveyor(survey),
        store,
        journal,
        clock: new FixedClock("2024-01-01T00:00:00Z"),
        hasher: new Sha256Hasher(),
      },
      { shiftId: "shift-1", maxFunctions: 5 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.parked).toBe(1);
    const batches = await store.list();
    expect(batches).toHaveLength(1);
    expect(batches[0]?.state).toBe("parked");
    expect(batches[0]?.note).toBe("reads_annotations");
  });
});

describe("buildReport edge evidence", () => {
  it("fills empty pull request and note evidence honestly", async () => {
    const store = new FakeBatchStore();
    const journal = new FakeJournal();
    store.seed(
      plannedBatch({
        batchId: "mod-aaa11111",
        file: "lib/a.py",
        state: "merged",
        attempts: [
          {
            number: 1,
            tokensUsed: 0,
            baseSha: SHA(0),
            headSha: SHA(1),
            certificate: makeCertificate("certified", SHA(1)),
            reason: null,
          },
        ],
      }),
    );
    store.seed(
      plannedBatch({
        batchId: "mod-bbb22222",
        file: "lib/b.py",
        state: "parked",
        note: null,
      }),
    );
    const report = await buildReport({ store, journal });
    expect(report.merged[0]?.evidence.pullRequest).toBe("");
    expect(report.needsDecision[0]?.evidence.reason).toBe("parked");
  });
});

describe("renderReport", () => {
  it("renders empty sections as none and omits empty evidence suffixes", () => {
    const empty = {
      merged: [],
      needsDecision: [],
      wentWrong: [],
      crashesAndResumes: [],
      endReason: null,
      numbers: { batches: 0, merged: 0, parked: 0, attempts: 0, tokensUsed: 0 },
    };
    expect(renderReport(empty)).toContain("_None._");

    const withEmptyEvidence = renderReport({
      ...empty,
      merged: [{ text: "Merged a.py", evidence: {} }],
    });
    expect(withEmptyEvidence).toContain("- Merged a.py");
    expect(withEmptyEvidence).not.toContain("Merged a.py (");
  });
});
