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
  witnessBatch,
} from "../src/index.ts";
import { fakeCrew, plannedBatch, SHA } from "./fakes/index.ts";

const batchId = "thing-12345678";
const ref = { batchId, attempt: 1 };
const second = { ...ref, attempt: 2 };
const branch = `nt/${batchId}`;
const illegal = { ok: false, error: { code: "illegal_transition" } };
const plan = plannedBatch({ batchId, file: "lib/thing.py" });
function crew() {
  const d = fakeCrew();
  d.store.seed(plan);
  return d;
}
async function certified() {
  const d = crew();
  await claimBatch(d, ref);
  await annotateBatch(d, ref, "type f");
  expect(await witnessBatch(d, ref)).toMatchObject({ value: { batch: { state: "certified" } } });
  return d;
}
async function ready() {
  const d = await certified();
  await publishBatch(d, ref);
  await awaitGate(d, ref, 500);
  expect(await judgeBatch(d, ref)).toMatchObject({ value: { decision: { kind: "merge" } } });
  return d;
}

describe("attempt identity", () => {
  it("rejects gaps, missing steps, an unearned retry and stale calls without effects", async () => {
    const d = crew();
    expect(await claimBatch(d, second)).toMatchObject(illegal);
    expect(await annotateBatch(d, ref, "type f")).toMatchObject(illegal);
    await claimBatch(d, ref);
    expect(await witnessBatch(d, ref)).toMatchObject(illegal);
    expect(await annotateBatch(d, second, "type f")).toMatchObject(illegal);
    await annotateBatch(d, ref, "type f");
    expect(await publishBatch(d, ref)).toMatchObject(illegal);
    await witnessBatch(d, ref);
    await publishBatch(d, ref);
    expect(await judgeBatch(d, ref)).toMatchObject(illegal);
    expect(await claimBatch(d, second)).toMatchObject(illegal);
    d.qualityGate.check = { status: "failed", issues: [] };
    await awaitGate(d, ref, 300);
    expect(await mergeBatch(d, ref)).toMatchObject(illegal);
    await judgeBatch(d, ref);
    expect(await mergeBatch(d, ref)).toMatchObject(illegal);
    expect(await claimBatch(d, second)).toMatchObject({
      value: { batch: { state: "claimed", decision: null } },
    });
    const before = await d.store.list();
    const count = d.journal.events.length;
    for (const result of [
      await claimBatch(d, ref),
      await annotateBatch(d, ref, "type f"),
      await witnessBatch(d, ref),
      await publishBatch(d, ref),
      await awaitGate(d, ref, 300),
      await judgeBatch(d, ref),
      await mergeBatch(d, ref),
      await parkBatch(d, ref, "stale"),
    ]) {
      expect(result).toMatchObject(illegal);
    }
    expect(await d.store.list()).toEqual(before);
    expect(d.journal.events).toHaveLength(count);
    expect(d.forge.merged).toHaveLength(0);
  });

  it("replays completed earlier steps even after the same attempt has merged", async () => {
    const d = await ready();
    await mergeBatch(d, ref);
    d.qualityGate.check = { status: "failed", issues: [] };
    d.witness.verdict = "rejected";
    expect(await claimBatch(d, ref)).toMatchObject({
      value: { attempt: { number: 1, baseSha: SHA(0) } },
    });
    expect(await annotateBatch(d, ref, "type f")).toMatchObject({
      value: { headSha: SHA(1), worktree: { path: d.workbench.created[0] } },
    });
    expect(await witnessBatch(d, ref)).toMatchObject({
      value: { certificate: { verdict: "certified" } },
    });
    expect(await publishBatch(d, ref)).toMatchObject({ value: { pullRequest: { state: "open" } } });
    expect(await awaitGate(d, ref, 300)).toMatchObject({ value: { gate: { status: "passed" } } });
    expect(await judgeBatch(d, ref)).toMatchObject({ value: { decision: { kind: "merge" } } });
    expect((await d.store.load(batchId))?.state).toBe("merged");
    expect(
      d.journal.events
        .slice(-6)
        .every((e) => e.type === "replayed" && e.attempt === 1 && e.batch === batchId),
    ).toBe(true);
  });

  it("judges no change with the Typist reason, stops on attempt three and never claims four", async () => {
    const d = crew();
    d.workbench.changed = false;
    d.typist.result = { kind: "incomplete", message: "nothing to type", tokensUsed: 10 };
    for (const attempt of [1, 2, 3]) {
      const current = { batchId, attempt };
      await claimBatch(d, current);
      await annotateBatch(d, current, "type f");
      const decision =
        attempt === 3
          ? { kind: "human", reason: expect.stringContaining("nothing to type") }
          : { kind: "retry", reasons: ["nothing to type"] };
      expect(await judgeBatch(d, current)).toMatchObject({ value: { decision } });
    }
    expect(await claimBatch(d, { batchId, attempt: 4 })).toMatchObject(illegal);
    expect((await buildReport(d)).numbers.tokensUsed).toBe(30);
  });
});

describe("interrupted Typist", () => {
  it("stops the leftover process and starts fresh on the same claim if there is no commit", async () => {
    const d = crew();
    await claimBatch(d, ref);
    vi.spyOn(d.workbench, "commit").mockRejectedValueOnce(new Error("killed"));
    await expect(annotateBatch(d, ref, "type f")).rejects.toThrow("killed");
    expect(await annotateBatch(d, ref, "type f")).toMatchObject({ value: { changed: true } });
    const [old, fresh] = d.typist.runs;
    expect(old).not.toBe(fresh);
    expect(d.typist.stopped).toEqual([old]);
    expect(d.workbench.cleaned).toEqual([old]);
    expect((await d.store.load(batchId))?.attempts).toHaveLength(1);
  });

  it("recovers an existing local commit even if the process died before saving the head", async () => {
    const d = crew();
    await claimBatch(d, ref);
    vi.spyOn(d.store, "save").mockRejectedValueOnce(new Error("killed"));
    await expect(annotateBatch(d, ref, "type f")).rejects.toThrow("killed");
    expect(await annotateBatch(d, ref, "type f")).toMatchObject({
      value: { changed: true, headSha: SHA(1), tokensUsed: 15 },
    });
    expect(d.typist.runs).toHaveLength(1);
    expect(d.workbench.commits).toHaveLength(1);
  });

  it("pauses without a commit or a new claim and counts tokens across resumed runs", async () => {
    const d = crew();
    await claimBatch(d, ref);
    d.typist.result = {
      kind: "unavailable",
      tokensUsed: 3,
      retryAfterMs: 60000,
      usage: { input: 7, cached: 5, output: 1 },
    };
    const paused = await annotateBatch(d, ref, "type f");
    expect(paused).toMatchObject({
      value: { kind: "unavailable", retryAfterMs: 60000, nextRun: 2, batch: { state: "claimed" } },
    });
    expect(d.workbench.commits).toHaveLength(0);
    expect(await annotateBatch(d, { ...ref, run: 3 }, "type f")).toMatchObject(illegal);
    d.typist.result = { kind: "unavailable", tokensUsed: 0 };
    expect(await annotateBatch(d, { ...ref, run: 2 }, "type f")).toMatchObject({
      value: { kind: "unavailable", nextRun: 3 },
    });
    d.typist.result = {
      kind: "incomplete",
      message: "done",
      tokensUsed: 10,
      usage: { input: 10, cached: 2, output: 2 },
    };
    const save = vi.spyOn(d.store, "save").mockRejectedValueOnce(new Error("killed"));
    await expect(annotateBatch(d, { ...ref, run: 3 }, "type f")).rejects.toThrow("killed");
    save.mockRestore();
    expect(await annotateBatch(d, { ...ref, run: 3 }, "type f")).toMatchObject({
      value: { changed: true },
    });
    expect((await buildReport(d)).numbers).toMatchObject({
      attempts: 1,
      tokensUsed: 13,
      usage: { input: 17, cached: 7, output: 3 },
    });
    expect(d.typist.runs).toHaveLength(3);
    expect(d.workbench.cleaned).toHaveLength(2);
  });
});

function humanMerge(): PullRequest {
  return { state: "merged", url: "pr/1", number: 1, baseSha: SHA(0), headSha: SHA(1) };
}

describe("changes on the forge", () => {
  it.each(["publish", "await_gate", "merge"])("recognizes a human merge at %s", async (step) => {
    const d = await certified();
    const gate = vi.spyOn(d.qualityGate, "gate");
    if (step !== "publish") await publishBatch(d, ref);
    if (step === "merge") {
      await awaitGate(d, ref, 500);
      await judgeBatch(d, ref);
    }
    d.forge.prs.set(branch, humanMerge());
    d.forge.baseHead = SHA(55);
    const base = vi.spyOn(d.forge, "headOfBaseBranch");
    const run = () => {
      if (step === "publish") return publishBatch(d, ref);
      if (step === "await_gate") return awaitGate(d, ref, 500);
      return mergeBatch(d, ref);
    };
    const result = await run();
    expect(result).toMatchObject({
      value: {
        batch: { state: "merged", note: "merged_by_human", pullRequest: { state: "merged" } },
      },
    });
    expect(await run()).toEqual(result);
    expect(d.forge.merged).toHaveLength(0);
    expect(base).not.toHaveBeenCalled();
    if (step !== "merge") expect(gate).not.toHaveBeenCalled();
    if (step === "publish") expect(d.forge.branches.size).toBe(0);
    expect((await buildReport(d)).merged[0]?.evidence.reason).toBe("merged_by_human");
  });

  it("retries on the new base without replacing the original judgment or merging", async () => {
    const d = await ready();
    d.forge.baseHead = SHA(17);
    const result = await mergeBatch(d, ref);
    expect(result).toMatchObject({
      value: {
        receipt: null,
        decision: { kind: "retry", reasons: [expect.stringContaining(SHA(17))] },
      },
    });
    expect(await judgeBatch(d, ref)).toMatchObject({ value: { decision: { kind: "merge" } } });
    expect(await mergeBatch(d, ref)).toEqual(result);
    expect(d.forge.merged).toHaveLength(0);
    expect(await claimBatch(d, second)).toMatchObject({
      value: { attempt: { number: 2, baseSha: SHA(17) } },
    });
    await annotateBatch(d, second, "start from the new base");
    expect(await witnessBatch(d, second)).toMatchObject({
      value: { certificate: { baseSha: SHA(17) } },
    });
    expect(await publishBatch(d, second)).toMatchObject({
      value: { pullRequest: { number: 1, headSha: SHA(2), baseSha: SHA(17) } },
    });
    await awaitGate(d, second, 500);
    await judgeBatch(d, second);
    expect(await mergeBatch(d, second)).toMatchObject({ value: { batch: { state: "merged" } } });
    expect(d.forge.merged).toHaveLength(1);
  });

  it("hands off rather than making a fourth attempt when the base keeps moving", async () => {
    const d = crew();
    for (const attempt of [1, 2, 3]) {
      const current = { batchId, attempt };
      await claimBatch(d, current);
      await annotateBatch(d, current, "type f");
      await witnessBatch(d, current);
      await publishBatch(d, current);
      await awaitGate(d, current, 500);
      await judgeBatch(d, current);
      d.forge.baseHead = SHA(10 + attempt);
      const result = await mergeBatch(d, current);
      expect(result).toMatchObject({
        value: { receipt: null, decision: { kind: attempt === 3 ? "human" : "retry" } },
      });
    }
    expect(d.forge.merged).toHaveLength(0);
    expect(await claimBatch(d, { batchId, attempt: 4 })).toMatchObject(illegal);
  });

  it("checks the base after the last ledger write and pins it during the merge", async () => {
    const d = await ready();
    const intent = d.ledger.recordIntent.bind(d.ledger);
    vi.spyOn(d.ledger, "recordIntent").mockImplementation(async (key) => {
      await intent(key);
      d.forge.baseHead = SHA(7);
    });
    const merge = vi.spyOn(d.forge, "merge");
    expect(await mergeBatch(d, ref)).toMatchObject({ value: { decision: { kind: "retry" } } });
    expect(merge).not.toHaveBeenCalled();

    const other = await ready();
    vi.spyOn(other.forge, "headOfBaseBranch").mockImplementationOnce(async () => {
      other.forge.baseHead = SHA(7);
      return SHA(0);
    });
    expect(await mergeBatch(other, ref)).toMatchObject({ value: { decision: { kind: "retry" } } });
    expect(other.forge.merged).toHaveLength(0);
  });

  it("recovers the exact receipt when the merge moved the base before the ledger outcome", async () => {
    const d = await ready();
    vi.spyOn(d.ledger, "recordOutcome").mockRejectedValueOnce(new Error("killed"));
    await expect(mergeBatch(d, ref)).rejects.toThrow("killed");
    expect(await mergeBatch(d, ref)).toMatchObject({
      value: { receipt: "merge-1", batch: { state: "merged", note: null } },
    });
    expect(d.forge.merged).toHaveLength(1);
  });
});
