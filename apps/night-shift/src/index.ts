import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { Misconfiguration } from "@night-typist/adapters";
import {
  batchTokens,
  buildReport,
  planShift,
  recheckMerge,
  reconcilePastIntent,
  resumeGate,
  type StoredBatch,
  unsafeMerge,
} from "@night-typist/application";
import { shiftBudget } from "@night-typist/domain";
import { type Active, BlindGate, load, record, unwrap } from "./actions.ts";
import { type Crew, event, type Store, shiftEvent } from "./crew.ts";
import { lastTurn, parkUnexpected, recoverParks, resumeTurn } from "./last-turn.ts";
import { ShiftEnded } from "./outages.ts";
import { workflowRun } from "./workflow.ts";

export type Progress = { tokens: number; tokenBudget: number; completed: number; common: Store };
function terminal(batch: StoredBatch) {
  return batch.state === "merged" || batch.state === "parked" || batch.state === "already_done";
}
async function finish(c: Crew, reason: string, blind = false) {
  await c.journal.append(shiftEvent("end_shift", reason));
  return { ...(await buildReport(c)), blind };
}
function errorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "Unexpected failure";
  const token = process.env.GITHUB_TOKEN;
  return (token ? message.replaceAll(token, "[redacted]") : message).slice(0, 500);
}
async function execute(c: Crew, active: Active) {
  try {
    if (!terminal(await load(c, active.batchId)) && !(await workflowRun(c, active)))
      return "interrupted";
    const batch = await load(c, active.batchId);
    if (!terminal(batch)) throw new Error(`Workflow stopped at ${batch.state}`);
    await record(c, batch);
    return "finished";
  } catch (error) {
    if (error instanceof Misconfiguration || error instanceof ShiftEnded) throw error;
    if (c.signal.aborted) return "interrupted";
    const batch = await load(c, active.batchId);
    const reason = errorMessage(error);
    await c.journal.append({
      ...event(batch, "unexpected", reason, { batch: batch.batchId }),
      type: "error",
    });
    const parked = terminal(batch) ? batch : await parkUnexpected(c, active, batch, reason);
    await record(c, parked);
    return "error";
  }
}
function startNext(c: Crew, batches: StoredBatch[], progress: Progress): Active | string {
  if (Date.now() >= c.end) return "shift_end";
  const next =
    batches.find((b) => !terminal(b)) ?? batches.find((b) => b.state === "parked" && b.retryFrom);
  if (!next) return "complete";
  if (progress.completed >= c.limit) return "max_batches";
  const tokensUsed = batches.reduce((sum, b) => sum + batchTokens(b), 0);
  const budget = shiftBudget({
    now: Date.now(),
    endOfShift: c.end,
    tokensUsed: progress.tokens + tokensUsed,
    tokenBudget: progress.tokenBudget,
  });
  if (!budget.canStart) return budget.reason;
  if (next.retryFrom) return lastTurn(c, next.batchId);
  return { id: randomUUID(), batchId: next.batchId, attempt: 1 };
}

export type Phase = "start" | "recover" | "continue";

function due(batch: StoredBatch, key: string) {
  if (terminal(batch)) return false;
  if (key.endsWith("/merge")) return batch.state === "published" && !batch.attempts.at(-1)?.merge;
  if (key.endsWith("/push") || key.endsWith("/open_pr")) return batch.state === "certified";
  return !batch.attempts.at(-1)?.gate || !!batch.pendingGate;
}
// A ledger intent can outlive the checkpoint and even the active pointer. Resume
// the existing attempt, never dispatch or charge another one for that intent.
async function pendingBatch(c: Crew): Promise<Active | null> {
  for (const key of c.store.pending()) {
    const batchId = key.slice(3, key.indexOf("@"));
    const batch = await c.store.load(batchId);
    if (!batch) throw new Misconfiguration(`Unknown batch for intent ${key}`);
    const attempt = batch.pendingGate ?? batch.attempts.at(-1);
    const sha = key.endsWith("/open_pr") ? attempt?.baseSha : attempt?.headSha;
    if (
      !attempt ||
      !sha ||
      !key.startsWith(`nt/${batchId}@${sha.slice(0, 12)}/`) ||
      !due(batch, key)
    ) {
      const updated = await c.retry("reconcile", () => reconcilePastIntent(c, batch, key));
      if (updated !== batch) await record(c, updated);
      continue;
    }
    const active = {
      id: randomUUID(),
      batchId,
      attempt: attempt.number,
      brief: c.store.get<string>(`dispatch:${batchId}`) ?? "Annotate only the listed functions.",
    };
    c.store.put("active", active);
    return active;
  }
  return null;
}
// Don't fetch a missing object hundreds of times: once before more work,
// once at the library boundary, and again on a new visit after a restart.
async function checkMerges(c: Crew, batches: StoredBatch[], checked?: Set<string>) {
  let stopped = batches.some((batch) => unsafeMerge(batch));
  for (const batch of batches) {
    if (batch.pullRequest?.tree !== "unverified") continue;
    if (!stopped && checked?.has(batch.batchId)) continue;
    const updated = await c.retry("verify_merge", () => recheckMerge(c, batch));
    checked?.add(batch.batchId);
    if (updated !== batch) await record(c, updated);
    if (unsafeMerge(updated)) stopped = true;
  }
  return stopped;
}
async function nextBatch(c: Crew, progress: Progress, phase: Phase, checked: Set<string>) {
  const saved = c.store.get<Active>("active") ?? (await pendingBatch(c));
  if (saved) {
    await resumeGate(c.store, saved);
    return saved;
  }
  const batches = await c.store.list();
  const next = phase === "recover" ? "complete" : startNext(c, batches, progress);
  if (await checkMerges(c, batches, typeof next === "string" ? undefined : checked))
    return "library_stopped";
  if (typeof next !== "string") {
    if (Date.now() >= c.end) return "shift_end";
    c.store.put("active", next);
  }
  return next;
}
async function run(c: Crew, progress: Progress, phase: Phase) {
  const previous = await c.store.loadPlan(c.id);
  if (previous && phase !== "continue") {
    await c.journal.append(shiftEvent("resume", "resumed", { shift: c.id }));
    await recoverParks(c);
  }
  unwrap(
    await c.retry("plan", () =>
      planShift(c, { shiftId: c.id, maxFunctions: c.config.maxFunctions }),
    ),
  );
  let errors = progress.common.get<number>("errors") ?? 0;
  const checked = new Set<string>();
  while (!c.signal.aborted) {
    const active = await nextBatch(c, progress, phase, checked);
    if (typeof active === "string") return active;
    await resumeTurn(c, active);
    const outcome = await execute(c, active);
    if (outcome === "interrupted") return outcome;
    // A repeat failure is not a fifth distinct broken batch.
    if (outcome !== "error") errors = 0;
    else if (!active.lastTurn) errors++;
    progress.completed++;
    progress.common.put("errors", errors);
    rmSync(join(c.state, "checkpoint.json"), { force: true });
    c.store.put("active", null);
    if (errors >= 5) {
      progress.common.put("errors", 0);
      await checkMerges(c, await c.store.list());
      return "unexpected_errors";
    }
  }
  return "interrupted";
}
export async function runTarget(c: Crew, progress: Progress, phase: Phase = "start") {
  try {
    const reason = await run(c, progress, phase);
    return await finish(c, reason);
  } catch (error) {
    if (error instanceof ShiftEnded) return finish(c, "shift_end");
    if (c.signal.aborted) return finish(c, "interrupted");
    if (!(error instanceof Misconfiguration)) throw error;
    const message = errorMessage(error);
    console.error(message);
    await c.journal.append({ ...shiftEvent("misconfigured", message), type: "error" });
    return finish(c, "misconfigured", error instanceof BlindGate);
  } finally {
    if (
      c.store.get("active") ||
      (await c.store.list()).some((b) => b.state === "parked" && b.retryFrom)
    )
      await c.workbench.suspend();
    else await c.workbench.cleanupAll();
  }
}
