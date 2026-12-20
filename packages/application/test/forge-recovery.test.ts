import { describe, expect, it, vi } from "vitest";
import {
  annotateBatch,
  awaitGate,
  claimBatch,
  judgeBatch,
  mergeBatch,
  type PullRequest,
  parkBatch,
  publishBatch,
  witnessBatch,
} from "../src/index.ts";
import { fakeCrew, plannedBatch, SHA } from "./fakes/index.ts";

const batchId = "thing-12345678";
const branch = `nt/${batchId}`;
const ref = { batchId, attempt: 1 };

async function certify() {
  const d = fakeCrew();
  d.store.seed(plannedBatch({ batchId, file: "lib/thing.py" }));
  await claimBatch(d, ref);
  await annotateBatch(d, ref, "type f");
  await witnessBatch(d, ref);
  return d;
}

async function published() {
  const d = await certify();
  const result = await publishBatch(d, ref);
  if (!result.ok) throw new Error(result.error.message);
  return { d, pr: result.value.pullRequest };
}

describe("recovering a publication", () => {
  it.each(["push", "open_pr"])(
    "reconciles an unrecorded %s without repeating it",
    async (action) => {
      const d = await certify();
      const push = vi.spyOn(d.forge, "push");
      const open = vi.spyOn(d.forge, "openPullRequest");
      const record = d.ledger.recordOutcome.bind(d.ledger);
      let failed = false;
      vi.spyOn(d.ledger, "recordOutcome").mockImplementation(async (key, receipt) => {
        if (!failed && key.endsWith(`/${action}`)) {
          failed = true;
          throw new Error("lost receipt");
        }
        await record(key, receipt);
      });
      await expect(publishBatch(d, ref)).rejects.toThrow("lost receipt");
      expect(await publishBatch(d, ref)).toMatchObject({
        value: { batch: { state: "published" }, pullRequest: { headSha: SHA(1) } },
      });
      expect(push).toHaveBeenCalledTimes(1);
      expect(open).toHaveBeenCalledTimes(1);
      expect(d.ledger.entries.size).toBe(2);
    },
  );

  it("replays a closure observed after pushing but before opening", async () => {
    const d = await certify();
    const pr: PullRequest = {
      number: 1,
      url: "pr/1",
      state: "closed",
      headSha: SHA(1),
      baseSha: SHA(0),
    };
    vi.spyOn(d.forge, "findPullRequest").mockResolvedValueOnce(null).mockResolvedValueOnce(pr);
    const parked = await publishBatch(d, ref);
    expect(parked).toMatchObject({
      value: { parked: true, batch: { note: "pull_request_closed" } },
    });
    expect(await publishBatch(d, ref)).toEqual(parked);
    expect(d.forge.prs.size).toBe(0);
  });

  it("rejects malformed effect keys before pushing or opening", async () => {
    const d = await certify();
    const batch = await d.store.load(batchId);
    const attempt = batch?.attempts[0];
    if (!batch || !attempt?.certificate) throw new Error("no certificate");
    for (const [headSha, baseSha] of [
      ["bad", SHA(0)],
      [SHA(1), "bad"],
    ] as const) {
      d.store.seed({
        ...batch,
        attempts: [
          { ...attempt, headSha, baseSha, certificate: { ...attempt.certificate, headSha } },
        ],
      });
      expect(await publishBatch(d, ref)).toMatchObject({ error: { code: "invalid_sha" } });
    }
    expect(d.forge.branches.size).toBe(0);
    expect(d.forge.prs.size).toBe(0);
  });
});

describe.each(["gate", "merge"])("forge changes before %s", (step) => {
  async function prepare() {
    const { d, pr } = await published();
    if (step === "merge") {
      await awaitGate(d, ref, 500);
      await judgeBatch(d, ref);
    }
    const run = () => (step === "merge" ? mergeBatch(d, ref) : awaitGate(d, ref, 500));
    return { d, pr, run };
  }
  it("parks a closed PR and does not act", async () => {
    const { d, pr, run } = await prepare();
    d.forge.prs.set(branch, { ...pr, state: "closed" });
    const result = await run();
    expect(result).toMatchObject({
      value: { batch: { state: "parked", note: "pull_request_closed" } },
    });
    expect(await run()).toEqual(result);
    expect(d.forge.merged).toHaveLength(0);
  });
  it("fails closed if the PR disappears or its head changes", async () => {
    const { d, pr, run } = await prepare();
    d.forge.prs.delete(branch);
    expect(await run()).toMatchObject({ error: { code: "cannot_lookup" } });
    d.forge.prs.set(branch, { ...pr, headSha: SHA(2) });
    expect(await run()).toMatchObject({ error: { code: "wrong_commit" } });
    expect(d.forge.merged).toHaveLength(0);
    expect((await d.store.load(batchId))?.state).toBe("published");
  });
});

it("does not park a completed merge or trust an absent certificate", async () => {
  const { d } = await published();
  await awaitGate(d, ref, 500);
  const batch = await d.store.load(batchId);
  const attempt = batch?.attempts[0];
  if (!batch || !attempt) throw new Error("missing attempt");
  d.store.seed({ ...batch, attempts: [{ ...attempt, certificate: null }] });
  expect(await judgeBatch(d, ref)).toMatchObject({ error: { code: "missing_certificate" } });
  d.store.seed({
    ...batch,
    attempts: [{ ...attempt, certificate: null, decision: { kind: "merge" } }],
  });
  expect(await mergeBatch(d, ref)).toMatchObject({ error: { code: "missing_evidence" } });
  d.store.seed(batch);
  await judgeBatch(d, ref);
  await mergeBatch(d, ref);
  expect(await parkBatch(d, ref, "too late")).toMatchObject({
    error: { code: "illegal_transition" },
  });
});
