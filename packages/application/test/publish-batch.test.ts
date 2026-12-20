import { describe, expect, it, vi } from "vitest";
import type { StoredBatch } from "../src/index.ts";
import { publishBatch } from "../src/index.ts";
import {
  FakeBatchStore,
  FakeForge,
  FakeJournal,
  FakeLedger,
  makeCertificate,
  SHA,
} from "./fakes/index.ts";

function certified(batchId: string, headSha: string, baseSha = SHA(0)): StoredBatch {
  return {
    batchId,
    file: "lib/thing.py",
    functions: [{ qualname: "f", line: 4, annotated: false, complexity: 3 }],
    state: "certified",
    attempts: [
      {
        number: 1,
        tokensUsed: 0,
        baseSha,
        headSha,
        certificate: makeCertificate("certified", headSha),
        reason: null,
      },
    ],
    pullRequest: null,
    decision: null,
    note: null,
  };
}

describe("publishBatch", () => {
  it("pushes the certified commit and opens a pull request", async () => {
    const store = new FakeBatchStore();
    const forge = new FakeForge();
    const ledger = new FakeLedger();
    const journal = new FakeJournal();
    const head = SHA(1);
    const b = certified("mod-abc12345", head);
    store.seed({
      ...b,
      attempts: b.attempts.map((a) => ({
        ...a,
        certificate: { ...makeCertificate("certified", head), newAnyPlaces: ["f.x", "f.return"] },
        anyReasons: { "f.x": "Plugin supplies the value", "old.x": "irrelevant" },
      })),
      functions: [
        ...b.functions,
        { qualname: "omitted", annotated: false, line: 7, complexity: 2 },
      ],
    });
    const open = vi.spyOn(forge, "openPullRequest");

    const result = await publishBatch(
      { store, forge, ledger, journal },
      { batchId: "mod-abc12345", attempt: 1 },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.parked).toBe(false);
    expect(open).toHaveBeenCalledWith(
      "nt/mod-abc12345",
      SHA(0),
      head,
      expect.objectContaining({
        title: "Add type hints to lib/thing.py: f",
        body: expect.stringContaining("omitted"),
      }),
    );
    const description = open.mock.calls[0]?.[3];
    if (!description) throw new Error("Missing PR description");
    for (const text of [
      "| Check | Result |",
      "| Program unchanged | Passed |",
      "| Static type checks | Passed |",
      "1 of 1",
      "real calls",
      "Kept as Any on purpose:",
      "f.x: Plugin supplies the value",
      "Left out",
      "no reason",
    ])
      expect(description.body).toContain(text);
    expect(description.body).not.toMatch(/Tirion|Omega|Witness|mypy|Ollama/i);
    expect(result.value.batch.state).toBe("published");
    expect(result.value.branch.headSha).toBe(head);
    expect(result.value.pullRequest.state).toBe("open");
    expect(forge.prs.get("nt/mod-abc12345")?.number).toBe(result.value.pullRequest.number);
  });

  it("refuses a commit that has no certified certificate for exactly that commit", async () => {
    const store = new FakeBatchStore();
    const forge = new FakeForge();
    const ledger = new FakeLedger();
    const journal = new FakeJournal();
    const head = SHA(1);
    const rejected = certified("mod-abc12345", head);
    const rejectedAttempt = rejected.attempts[0];
    if (!rejectedAttempt) throw new Error("no attempt");
    store.seed({
      ...rejected,
      attempts: [{ ...rejectedAttempt, certificate: makeCertificate("rejected", head) }],
    });

    const result = await publishBatch(
      { store, forge, ledger, journal },
      { batchId: "mod-abc12345", attempt: 1 },
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "not_certified", message: "Batch mod-abc12345 has no certified certificate" },
    });
    expect(forge.branches.size).toBe(0);
  });

  it("reuses the pull request on a second attempt while pushing its own new commit", async () => {
    const store = new FakeBatchStore();
    const forge = new FakeForge();
    const ledger = new FakeLedger();
    const journal = new FakeJournal();
    const head1 = SHA(1);
    store.seed(certified("mod-abc12345", head1));

    const first = await publishBatch(
      { store, forge, ledger, journal },
      { batchId: "mod-abc12345", attempt: 1 },
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const firstNumber = first.value.pullRequest.number;

    // A retry: same batch, same base, a new head commit.
    const head2 = SHA(2);
    const secondBatch = certified("mod-abc12345", head2);
    const secondAttempt = secondBatch.attempts[0];
    if (!secondAttempt) throw new Error("no attempt");
    store.seed({
      ...secondBatch,
      attempts: [{ ...secondAttempt, number: 2, headSha: head2 }],
    });

    const second = await publishBatch(
      { store, forge, ledger, journal },
      { batchId: "mod-abc12345", attempt: 2 },
    );
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value.pullRequest.number).toBe(firstNumber);
    expect(second.value.branch.headSha).toBe(head2);
    expect(second.value.pullRequest.headSha).toBe(head2);
    expect((await store.load("mod-abc12345"))?.pullRequest?.headSha).toBe(head2);
    // Only one pull request was ever opened.
    expect(forge.prs.size).toBe(1);
  });

  it("parks the batch instead of reopening a pull request a human closed", async () => {
    const store = new FakeBatchStore();
    const forge = new FakeForge();
    const ledger = new FakeLedger();
    const journal = new FakeJournal();
    const head = SHA(1);
    store.seed(certified("mod-abc12345", head));
    forge.prs.set("nt/mod-abc12345", {
      url: "https://forge.example/pr/9",
      number: 9,
      state: "closed",
      baseSha: SHA(0),
      headSha: head,
    });

    const result = await publishBatch(
      { store, forge, ledger, journal },
      { batchId: "mod-abc12345", attempt: 1 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.parked).toBe(true);
    expect(result.value.batch.state).toBe("parked");
    expect(result.value.batch.note).toBe("pull_request_closed");
    expect(forge.branches.size).toBe(0);
    expect(forge.prs.size).toBe(1);
  });
});
