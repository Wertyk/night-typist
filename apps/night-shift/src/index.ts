import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { Misconfiguration } from "@night-typist/adapters";
import { buildReport, parkBatch, planShift, type StoredBatch } from "@night-typist/application";
import { shiftBudget } from "@night-typist/domain";
import { type Active, load, record, unwrap } from "./actions.ts";
import { type Crew, event, type Store, shiftEvent } from "./crew.ts";
import { ShiftEnded } from "./outages.ts";
import { workflowRun } from "./workflow.ts";

export type Progress = { tokens: number; tokenBudget: number; completed: number; common: Store };
function terminal(batch: StoredBatch) {
  return batch.state === "merged" || batch.state === "parked" || batch.state === "already_done";
}
async function finish(c: Crew, reason: string) {
  await c.journal.append(shiftEvent("end_shift", reason));
  const data = await buildReport(c);
  const errors = (await c.journal.list())
    .filter((e) => e.type === "error")
    .map((e) => ({ text: e.outcome, evidence: e.evidence }));
  return { ...data, wentWrong: [...data.wentWrong, ...errors] };
}
function errorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "Unexpected failure";
  const token = process.env.GITHUB_TOKEN;
  return (token ? message.replaceAll(token, "[redacted]") : message).slice(0, 500);
}
async function execute(c: Crew, active: Active) {
  try {
    if (!(await workflowRun(c, active))) return "interrupted";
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
    const parked = terminal(batch)
      ? batch
      : unwrap(
          await parkBatch(c, { batchId: batch.batchId, attempt: batch.attempts.length }, reason),
        ).batch;
    await record(c, parked);
    return "error";
  }
}
function startNext(c: Crew, batches: StoredBatch[], progress: Progress) {
  const next = batches.find((b) => !terminal(b));
  if (!next) return "complete";
  if (progress.completed >= c.limit) return "max_batches";
  const tokensUsed = batches.flatMap((b) => b.attempts).reduce((sum, a) => sum + a.tokensUsed, 0);
  const budget = shiftBudget({
    now: Date.now(),
    endOfShift: c.end,
    tokensUsed: progress.tokens + tokensUsed,
    tokenBudget: progress.tokenBudget,
  });
  if (!budget.canStart) return budget.reason;
  const active: Active = { id: randomUUID(), batchId: next.batchId, attempt: 1 };
  c.store.put("active", active);
  return active;
}
async function run(c: Crew, progress: Progress) {
  const previous = await c.store.loadPlan(c.id);
  if (previous) await c.journal.append(shiftEvent("resume", "resumed", { shift: c.id }));
  unwrap(
    await c.retry("plan", () =>
      planShift(c, { shiftId: c.id, maxFunctions: c.config.maxFunctions }),
    ),
  );
  let errors = progress.common.get<number>("errors") ?? 0;
  while (!c.signal.aborted) {
    if (Date.now() >= c.end) return "shift_end";
    const active = c.store.get<Active>("active") ?? startNext(c, await c.store.list(), progress);
    if (typeof active === "string") return active;
    const outcome = await execute(c, active);
    if (outcome === "interrupted") return outcome;
    errors = outcome === "error" ? errors + 1 : 0;
    progress.completed++;
    progress.common.put("errors", errors);
    rmSync(join(c.state, "checkpoint.json"), { force: true });
    c.store.put("active", null);
    if (errors >= 5) {
      progress.common.put("errors", 0);
      return "unexpected_errors";
    }
  }
  return "interrupted";
}
export async function runTarget(c: Crew, progress: Progress) {
  try {
    const reason = await run(c, progress);
    return await finish(c, reason);
  } catch (error) {
    if (error instanceof ShiftEnded) return finish(c, "shift_end");
    if (c.signal.aborted) return finish(c, "interrupted");
    if (!(error instanceof Misconfiguration)) throw error;
    const message = errorMessage(error);
    console.error(message);
    await c.journal.append({ ...shiftEvent("misconfigured", message), type: "error" });
    return finish(c, "misconfigured");
  } finally {
    if (c.store.get("active")) await c.workbench.suspend();
    else await c.workbench.cleanupAll();
  }
}
