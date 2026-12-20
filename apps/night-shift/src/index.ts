import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { atomicWrite, sqliteState } from "@night-typist/adapters";
import {
  buildReport,
  parkBatch,
  planShift,
  type ReportData,
  renderReport,
  type StoredBatch,
} from "@night-typist/application";
import { shiftBudget } from "@night-typist/domain";
import { type Active, load, record, unwrap } from "./actions.ts";
import { type Crew, createCrew, event, type ShiftOptions, shiftEvent } from "./crew.ts";
import { workflowRun } from "./workflow.ts";

export function report(output: string, data: ReportData) {
  atomicWrite(join(output, "report.md"), renderReport(data));
  const { merged, parked, attempts, tokensUsed } = data.numbers;
  console.log(
    `${merged} merged, ${parked} parked, ${attempts} attempts, ${tokensUsed} tokens. End: ${data.endReason}`,
  );
}
function terminal(batch: StoredBatch) {
  return batch.state === "merged" || batch.state === "parked";
}
async function finish(c: Crew, reason: string) {
  await c.journal.append(shiftEvent("end_shift", reason));
  const data = await buildReport(c);
  const errors = (await c.journal.list())
    .filter((e) => e.type === "error")
    .map((e) => ({ text: e.outcome, evidence: e.evidence }));
  const summary = { ...data, wentWrong: [...data.wentWrong, ...errors] };
  await c.journal.append(shiftEvent("summary", "reported", { report: JSON.stringify(summary) }));
  report(c.output, summary);
  return reason === "unexpected_errors" ? 1 : 0;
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
function startNext(c: Crew, batches: StoredBatch[], endOfShift: number, completed: number) {
  const next = batches.find((b) => !terminal(b));
  if (!next) return "complete";
  if (completed >= c.limit) return "max_batches";
  const tokensUsed = batches.flatMap((b) => b.attempts).reduce((sum, a) => sum + a.tokensUsed, 0);
  const budget = shiftBudget({
    now: Date.now(),
    endOfShift,
    tokensUsed,
    tokenBudget: c.config.tokenBudget,
  });
  if (!budget.canStart) return budget.reason;
  const active: Active = { id: randomUUID(), batchId: next.batchId, attempt: 1 };
  c.store.put("active", active);
  return active;
}
async function run(c: Crew) {
  const previous = await c.store.loadPlan(c.id);
  if (previous) await c.journal.append(shiftEvent("resume", "resumed", { shift: c.id }));
  unwrap(await planShift(c, { shiftId: c.id, maxFunctions: c.config.maxFunctions }));
  const plan = await c.store.loadPlan(c.id);
  const end = Date.parse(plan?.startedAt ?? c.clock.now()) + c.hours * 3600000;
  let errors = c.store.get<number>("errors") ?? 0;
  for (let completed = 0; !c.signal.aborted; completed++) {
    const active =
      c.store.get<Active>("active") ?? startNext(c, await c.store.list(), end, completed);
    if (typeof active === "string") return active;
    const outcome = await execute(c, active);
    if (outcome === "interrupted") return outcome;
    errors = outcome === "error" ? errors + 1 : 0;
    c.store.put("errors", errors);
    rmSync(join(c.state, "checkpoint.json"), { force: true });
    c.store.put("active", null);
    if (errors >= 3) {
      c.store.put("errors", 0);
      return "unexpected_errors";
    }
  }
  return "interrupted";
}
export async function start(options: ShiftOptions) {
  const store = sqliteState(options.state);
  try {
    const c = await createCrew(options, store);
    const reason = await run(c);
    if (reason === "interrupted") await c.workbench.suspend();
    else await c.workbench.cleanupAll();
    return await finish(c, reason);
  } finally {
    store.close();
  }
}
