import type { GateResult } from "@night-typist/domain";
import { describe, expect, it } from "vitest";
import type { StoredBatch } from "../src/index.ts";
import {
  annotateBatch,
  awaitGate,
  claimBatch,
  judgeBatch,
  mergeBatch,
  parkBatch,
  planShift,
  publishBatch,
  witnessBatch,
} from "../src/index.ts";
import { fakeCrew as deps, makeCertificate, plannedBatch, SHA } from "./fakes/index.ts";

const BATCH = "mod-abc12345";
const FILE = "lib/thing.py";

const ref = { batchId: BATCH, attempt: 1 };
const unknown = { batchId: "nope", attempt: 1 };

function publishedBatch(overrides: Partial<StoredBatch> = {}): StoredBatch {
  const head = SHA(1);
  return plannedBatch({
    batchId: BATCH,
    file: FILE,
    state: "published",
    attempts: [
      {
        number: 1,
        tokensUsed: 0,
        baseSha: SHA(0),
        headSha: head,
        certificate: makeCertificate("certified", head),
        reason: null,
      },
    ],
    pullRequest: {
      url: "https://forge.example/pr/1",
      number: 1,
      state: "open",
      baseSha: SHA(0),
      headSha: head,
    },
    ...overrides,
  });
}

describe("use case guardrails", () => {
  it("claimBatch rejects an unknown batch and an unclaimable state", async () => {
    const d = deps();
    expect(await claimBatch(d, unknown)).toMatchObject({
      ok: false,
      error: { code: "unknown_batch" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "claimed" }));
    expect(await claimBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
  });

  it("annotateBatch reports a no-change Typist run as a rejected attempt", async () => {
    const d = deps();
    d.workbench.changed = false;
    d.typist.result = { kind: "incomplete", message: "did my best", tokensUsed: 30 };
    d.store.seed(
      plannedBatch({
        batchId: BATCH,
        file: FILE,
        state: "claimed",
        attempts: [
          {
            number: 1,
            tokensUsed: 0,
            baseSha: SHA(0),
            headSha: null,
            certificate: null,
            reason: null,
          },
        ],
      }),
    );
    const result = await annotateBatch(d, ref, "add hints");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.changed).toBe(false);
    expect(result.value.batch.state).toBe("rejected");
    expect(result.value.batch.attempts[0]?.reason).toBe("did my best");
    expect(result.value.worktree).toBeNull();
  });

  it("annotateBatch rejects a non-claimed batch and a missing attempt", async () => {
    const d = deps();
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "annotated" }));
    expect(await annotateBatch(d, ref, "add hints")).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "claimed" }));
    expect(await annotateBatch(d, ref, "add hints")).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
  });

  it("witnessBatch requires an annotated batch with a head commit", async () => {
    const d = deps();
    expect(await witnessBatch(d, unknown)).toMatchObject({
      ok: false,
      error: { code: "unknown_batch" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "certified" }));
    expect(await witnessBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
    d.store.seed(
      plannedBatch({
        batchId: BATCH,
        file: FILE,
        state: "annotated",
        attempts: [
          {
            number: 1,
            tokensUsed: 0,
            baseSha: SHA(0),
            headSha: null,
            certificate: null,
            reason: null,
          },
        ],
      }),
    );
    expect(await witnessBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
  });

  it("publishBatch refuses a certificate for a different commit", async () => {
    const d = deps();
    const head = SHA(1);
    d.store.seed(
      plannedBatch({
        batchId: BATCH,
        file: FILE,
        state: "certified",
        attempts: [
          {
            number: 1,
            tokensUsed: 0,
            baseSha: SHA(0),
            headSha: SHA(2),
            certificate: makeCertificate("certified", head),
            reason: null,
          },
        ],
      }),
    );
    expect(await publishBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "wrong_commit" },
    });
  });

  it("awaitGate guards its inputs", async () => {
    const d = deps();
    expect(await awaitGate(d, unknown, 1)).toMatchObject({
      ok: false,
      error: { code: "unknown_batch" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "certified" }));
    expect(await awaitGate(d, ref, 1)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "published", attempts: [] }));
    expect(await awaitGate(d, ref, 1)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
  });

  it("awaitGate requires a pull request", async () => {
    const d = deps();
    d.store.seed(
      plannedBatch({
        batchId: BATCH,
        file: FILE,
        state: "published",
        attempts: [
          {
            number: 1,
            tokensUsed: 0,
            baseSha: SHA(0),
            headSha: SHA(1),
            certificate: null,
            reason: null,
          },
        ],
      }),
    );
    expect(await awaitGate(d, ref, 1)).toMatchObject({
      ok: false,
      error: { code: "missing_pull_request" },
    });
  });

  it("judgeBatch guards its inputs and needs a certificate", async () => {
    const d = deps();
    expect(await judgeBatch(d, unknown)).toMatchObject({
      ok: false,
      error: { code: "unknown_batch" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "certified" }));
    expect(await judgeBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "rejected", attempts: [] }));
    expect(await judgeBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
  });

  it("mergeBatch refuses to merge unsafe evidence and guards its inputs", async () => {
    const d = deps();
    expect(await mergeBatch(d, unknown)).toMatchObject({
      ok: false,
      error: { code: "unknown_batch" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "certified" }));
    expect(await mergeBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "published", attempts: [] }));
    expect(await mergeBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });

    const head = SHA(1);
    const batch = publishedBatch();
    const attempt = batch.attempts[0];
    if (!attempt) throw new Error("missing attempt");
    const gateWithNewIssue: GateResult = {
      status: "passed",
      headSha: head,
      oldIssues: [],
      newIssues: [{ rule: "types", file: FILE, message: "Fix this hint" }],
    };
    const decision = { kind: "merge" } as const;
    d.store.seed({
      ...batch,
      decision,
      attempts: [{ ...attempt, gate: gateWithNewIssue, decision }],
    });
    expect(await mergeBatch(d, ref)).toMatchObject({
      ok: false,
      error: { code: "not_mergeable" },
    });
  });

  it("parkBatch guards its inputs", async () => {
    const d = deps();
    expect(await parkBatch(d, unknown, "reason")).toMatchObject({
      ok: false,
      error: { code: "unknown_batch" },
    });
    d.store.seed(plannedBatch({ batchId: BATCH, file: FILE, state: "merged" }));
    expect(await parkBatch(d, ref, "reason")).toMatchObject({
      ok: false,
      error: { code: "illegal_transition" },
    });
  });

  it("planShift surfaces a plan failure", async () => {
    const d = deps();
    const result = await planShift(d, { shiftId: "shift-1", maxFunctions: 0 });
    expect(result).toEqual({
      ok: false,
      error: {
        code: "plan_invalid_max_functions",
        message: "Planning failed: invalid_max_functions",
      },
    });
  });
});
