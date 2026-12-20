import { describe, expect, it, vi } from "vitest";
import {
  annotateBatch,
  awaitGate,
  buildReport,
  claimBatch,
  judgeBatch,
  mergeBatch,
  type PullRequest,
  parkBatch,
  publishBatch,
  reconcilePastIntent,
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

it("does not credit a superseded push or issue it again", async () => {
  const { d, pr } = await published();
  const key = `${branch}@${SHA(7).slice(0, 12)}/push`;
  const batch = await d.store.load(batchId);
  if (!batch) throw new Error();
  await d.ledger.recordIntent(key);
  const push = vi.spyOn(d.forge, "push");
  await reconcilePastIntent(d, batch, key);
  expect((await d.ledger.lookup(key))?.receipt).toEqual({
    state: "superseded",
    observed: pr.headSha,
  });
  expect(push).not.toHaveBeenCalled();
});
it("an interrupted PR open uses a stable lookup before reissuing the action", async () => {
  const d = await certify();
  vi.spyOn(d.forge, "openPullRequest").mockRejectedValueOnce(new Error("lost"));
  await expect(publishBatch(d, ref)).rejects.toThrow("lost");
  const find = vi.spyOn(d.forge, "findPullRequest");
  expect(await publishBatch(d, ref)).toMatchObject({ value: { batch: { state: "published" } } });
  expect(find).toHaveBeenCalledWith(branch, "open");
});
it("stores the merge before fetching its tree and retries only the comparison", async () => {
  const { d } = await published();
  await awaitGate(d, ref, 500);
  await judgeBatch(d, ref);
  const key = `${branch}@${SHA(1).slice(0, 12)}/merge`;
  const compare = vi
    .spyOn(d.workbench, "mergeTree")
    .mockRejectedValueOnce(new Error("fetch failed"));
  await expect(mergeBatch(d, ref)).rejects.toThrow("fetch failed");
  expect((await d.ledger.lookup(key))?.receipt).toMatchObject({ mergeReceipt: "merge-1" });
  const lookup = vi.spyOn(d.forge, "findPullRequest");
  expect(await mergeBatch(d, ref)).toMatchObject({ value: { tree: "certified" } });
  expect(lookup).not.toHaveBeenCalled();
  expect(d.forge.merged).toHaveLength(1);
  expect(compare).toHaveBeenCalledTimes(2);
});
it("a merge with unreadable trees stays merged but cannot count as certified", async () => {
  const { d } = await published();
  await awaitGate(d, ref, 500);
  await judgeBatch(d, ref);
  vi.spyOn(d.workbench, "mergeTree").mockResolvedValue(null);
  expect(await mergeBatch(d, ref)).toMatchObject({
    value: { tree: "unverified", batch: { state: "merged" } },
  });
  expect((await buildReport(d)).wentWrong).toMatchObject([
    { text: "merge_tree_unverified", evidence: { detail: expect.stringContaining("pending") } },
  ]);
});
describe("a blind quality gate", () => {
  const blind = { status: "blind", issues: [] } as const;
  it.each(["closed", "open"])(
    "reconciles a lost %s response and waits only once more",
    async (lost) => {
      const { d, pr } = await published();
      const change = d.forge.setPullRequestState.bind(d.forge);
      const patch = vi
        .spyOn(d.forge, "setPullRequestState")
        .mockImplementation(async (pull, state) => {
          const result = await change(pull, state);
          if (state === lost) throw new Error("lost response");
          return result;
        });
      const poll = vi.spyOn(d.qualityGate, "gate").mockImplementationOnce(async () => {
        expect(d.journal.events.at(-1)).toMatchObject({
          step: "await_gate",
          outcome: "waiting",
          batch: batchId,
          attempt: 1,
        });
        return blind;
      });
      await expect(awaitGate(d, ref, 500)).rejects.toThrow("lost response");
      expect(await awaitGate(d, ref, 500)).toMatchObject({ value: { gate: { status: "passed" } } });
      await awaitGate(d, ref, 500);
      expect(poll.mock.calls).toEqual([
        [pr, pr.headSha, 500],
        [pr, pr.headSha, 500],
      ]);
      expect(patch.mock.calls.map(([, state]) => state)).toEqual(["closed", "open"]);
      expect(d.journal.events.filter((e) => e.outcome === "waiting")).toHaveLength(1);
    },
  );
  it("puts only the blind attempt back, retaining its open PR and accounting for real tokens", async () => {
    const { d, pr } = await published();
    d.qualityGate.check = { status: "failed", issues: [] };
    await awaitGate(d, ref, 500);
    await judgeBatch(d, ref);
    const retry = { batchId, attempt: 2 };
    await claimBatch(d, retry);
    await annotateBatch(d, retry, "fix");
    await witnessBatch(d, retry);
    await publishBatch(d, retry);
    d.qualityGate.check = blind;
    const poll = vi.spyOn(d.qualityGate, "gate");
    expect(await awaitGate(d, retry, 500)).toMatchObject({
      value: {
        batch: {
          state: "planned",
          attempts: [{ number: 1 }],
          pullRequest: { number: pr.number, state: "open" },
        },
        gate: null,
      },
    });
    expect(poll).toHaveBeenCalledTimes(2);
    expect((await buildReport(d)).numbers).toMatchObject({
      attempts: 1,
      tokensUsed: 30,
      parked: 0,
    });
    expect(await judgeBatch(d, retry)).toMatchObject({ ok: false });
    expect(d.forge.prs.get(branch)).toMatchObject({ state: "open", headSha: SHA(2) });
  });
  it("does not undo a human closure during the wait", async () => {
    const { d, pr } = await published();
    const patch = vi.spyOn(d.forge, "setPullRequestState");
    vi.spyOn(d.qualityGate, "gate").mockImplementationOnce(async () => {
      d.forge.prs.set(branch, { ...pr, state: "closed" });
      return blind;
    });
    expect(await awaitGate(d, ref, 500)).toMatchObject({ value: { batch: { state: "parked" } } });
    expect(patch).not.toHaveBeenCalled();
  });
  it("does not touch a changed head before redelivery", async () => {
    const { d, pr } = await published();
    const patch = vi.spyOn(d.forge, "setPullRequestState");
    vi.spyOn(d.qualityGate, "gate").mockImplementationOnce(async () => {
      d.forge.prs.set(branch, { ...pr, headSha: SHA(2) });
      return blind;
    });
    expect(await awaitGate(d, ref, 500)).toMatchObject({ error: { code: "wrong_commit" } });
    expect(patch).not.toHaveBeenCalled();
  });
  it("does not trust a different commit returned by the reopen", async () => {
    const { d } = await published();
    const poll = vi.spyOn(d.qualityGate, "gate").mockResolvedValueOnce(blind);
    const change = d.forge.setPullRequestState.bind(d.forge);
    vi.spyOn(d.forge, "setPullRequestState").mockImplementation(async (pr, state) => {
      const updated = await change(pr, state);
      return state === "open" ? { ...updated, headSha: SHA(9) } : updated;
    });
    expect(await awaitGate(d, ref, 500)).toMatchObject({ error: { code: "wrong_commit" } });
    expect(poll).toHaveBeenCalledOnce();
  });
  it("respects a closure during the second wait instead of deferring a closed PR", async () => {
    const { d, pr } = await published();
    vi.spyOn(d.qualityGate, "gate")
      .mockResolvedValueOnce(blind)
      .mockImplementationOnce(async () => {
        d.forge.prs.set(branch, { ...pr, state: "closed" });
        return blind;
      });
    expect(await awaitGate(d, ref, 500)).toMatchObject({ value: { batch: { state: "parked" } } });
  });
  it("does not redeliver a timeout", async () => {
    const { d } = await published();
    d.qualityGate.check = { status: "timeout", issues: [] };
    const patch = vi.spyOn(d.forge, "setPullRequestState");
    await awaitGate(d, ref, 500);
    expect(await judgeBatch(d, ref)).toMatchObject({
      value: { decision: { kind: "human", reason: "Quality gate timed out" } },
    });
    expect(patch).not.toHaveBeenCalled();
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

it("checks the outside state just before parking, even after a timeout", async () => {
  const { d, pr } = await published();
  d.qualityGate.check = { status: "timeout", issues: [] };
  await awaitGate(d, ref, 500);
  await judgeBatch(d, ref);
  d.forge.prs.set(branch, { ...pr, state: "merged", mergedBy: "human" });
  expect(await parkBatch(d, ref, "timeout")).toMatchObject({
    value: { batch: { state: "merged", note: "merged_by_human" } },
  });
  expect(d.journal.events.some((e) => e.outcome === "parked")).toBe(false);
});
it("passes agreeing failed conditions to review without inventing issues", async () => {
  const { d } = await published();
  d.qualityGate.check = { status: "failed", issues: [], feedback: ["coverage below 80"] };
  await awaitGate(d, ref, 500);
  expect(await judgeBatch(d, ref)).toMatchObject({
    value: { decision: { kind: "retry", reasons: ["coverage below 80"] } },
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
