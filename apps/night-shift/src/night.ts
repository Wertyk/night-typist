import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  atomicWrite,
  fileJournal,
  Misconfiguration,
  publicText,
  type ShiftConfig,
  sqliteState,
  sweepTemporary,
  type Target,
} from "@night-typist/adapters";
import {
  type Journal,
  type ReportData,
  renderReport,
  reportSnapshot,
} from "@night-typist/application";
import type { Active } from "./actions.ts";
import { createCrew, type ShiftOptions, shiftEvent } from "./crew.ts";
import { preflight } from "./doctor.ts";
import { type Phase, type Progress, runTarget } from "./index.ts";
import { hash } from "./local.ts";
import { retryOutages, ShiftEnded } from "./outages.ts";

export type NightOptions = Omit<ShiftOptions, "config"> & { config: ShiftConfig };
type Part = { name: string; data?: ReportData; error?: string };
type Summary = { parts: Part[]; endReason: string };
function scoped(journal: Journal, target: string): Journal {
  return {
    append: (e) => journal.append({ ...e, evidence: { ...e.evidence, target } }),
    async list() {
      return (await journal.list()).filter((e) => e.evidence.target === target);
    },
  };
}
export function report(output: string, summary: Summary) {
  let merged = 0,
    parked = 0,
    attempts = 0,
    tokensUsed = 0,
    typed = 0;
  const sections = summary.parts.map(({ name, data, error }) => {
    if (!data) {
      const detail = error ? `misconfigured: ${error}` : "Not started";
      return `## ${name}\n\n${detail}\n`;
    }
    const n = data.numbers;
    merged += n.merged;
    parked += n.parked;
    attempts += n.attempts;
    tokensUsed += n.tokensUsed;
    typed += n.typed ?? 0;
    return renderReport(data)
      .replace("# Night shift report", `## ${name}`)
      .replaceAll("\n## ", "\n### ");
  });
  const header = `# Night shift report\n\n- Merged: ${merged}\n- Parked (need a decision): ${parked}\n- Functions typed: ${typed}\n- Attempts: ${attempts}\n- Tokens used: ${tokensUsed}\n- Shift ended: ${summary.endReason}\n`;
  atomicWrite(join(output, "report.md"), publicText(output, [header, ...sections].join("\n")));
  console.log(
    `${merged} merged, ${parked} parked, ${attempts} attempts, ${tokensUsed} tokens. End: ${summary.endReason}`,
  );
}
async function library(
  options: NightOptions,
  config: Target,
  progress: Progress,
  journal: Journal,
  deadline: number,
  phase: Phase,
) {
  const state = join(options.state, config.name);
  mkdirSync(state, { recursive: true });
  const store = sqliteState(state);
  try {
    const crew = await createCrew(
      { ...options, state, config, deadline, journal: scoped(journal, config.name) },
      store,
    );
    return await runTarget(crew, progress, phase);
  } finally {
    store.close();
  }
}
async function queuedTarget(
  options: NightOptions,
  target: ShiftConfig["targets"][number],
  journal: Journal,
) {
  const part: Part = { name: target.name };
  const item = { target, part, priority: 2, revisit: false };
  if ("error" in target) return item;
  const dir = join(options.state, target.name);
  if (!existsSync(join(dir, "state.sqlite"))) return item;
  const store = sqliteState(dir);
  try {
    if (!(await store.loadPlan(options.id))) return item;
    const batches = await store.list();
    // The resumed target can hit the budget before we revisit the other libraries.
    part.data = reportSnapshot(batches, await scoped(journal, target.name).list());
    if (store.pending().length || batches.some((b) => b.pullRequest?.tree === "unverified"))
      item.priority = 0;
    const active = store.get<Active>("active");
    if (active) {
      const current = batches.find((b) => b.batchId === active.batchId);
      // A deliberately deferred gate can coexist with the interrupted workflow.
      item.priority = current?.pendingGate ? 1 : 0;
    }
    return item;
  } finally {
    store.close();
  }
}
type Item = Awaited<ReturnType<typeof queuedTarget>>;
function visits(
  options: NightOptions,
  progress: Progress,
  journal: Journal,
  deadline: number,
  queue: Item[],
) {
  return async function visit(item: Item, phase: Phase) {
    const { target, part } = item;
    // startNext adds this target's durable spend. Replace its contribution on a revisit.
    progress.tokens -= part.data?.numbers.tokensUsed ?? 0;
    try {
      if ("error" in target) throw new Misconfiguration(target.error);
      const data = await library(options, target, progress, journal, deadline, phase);
      if (data.blind && !item.revisit) queue.push({ ...item, revisit: true });
      part.data = data;
      if (data.endReason === "misconfigured" || data.endReason === "library_stopped") return null;
      return data.endReason === "complete" ? null : data.endReason;
    } catch (error) {
      if (error instanceof ShiftEnded) return "shift_end";
      if (!(error instanceof Misconfiguration)) throw error;
      part.error = error.message;
      console.error(`${target.name}: ${error.message}`);
      await journal.append(shiftEvent("misconfigured", error.message, { target: target.name }));
      return null;
    } finally {
      progress.tokens += part.data?.numbers.tokensUsed ?? 0;
    }
  };
}

// A preflight can itself time out. Drain every interrupted library first,
// without allowing one recovered target to start its next batch.
async function drain(queue: Item[], visit: ReturnType<typeof visits>, signal: AbortSignal) {
  const interrupted = queue
    .filter((item) => item.priority < 2)
    .sort((a, b) => a.priority - b.priority);
  let stop: string | null = null;
  for (const item of interrupted) {
    if (signal.aborted) return "interrupted";
    stop = (await visit(item, "recover")) ?? stop;
  }
  return stop;
}

async function preflightQueue(
  options: NightOptions,
  queue: Item[],
  journal: Journal,
  deadline: number,
) {
  if (options.local) return;
  const { config, state, signal } = options;
  const checked = await preflight(
    config,
    state,
    retryOutages(journal, signal, () => deadline),
    { signal, deadline, journal },
  );
  // Revisit entries point to the original target. Match by its configuration
  // slot, not its name (a duplicate name is itself a configuration error).
  for (const item of queue) {
    item.target = checked.targets[config.targets.indexOf(item.target)] ?? item.target;
  }
}

async function work(
  options: NightOptions,
  progress: Progress,
  journal: Journal,
  deadline: number,
  queue: Item[],
) {
  const visit = visits(options, progress, journal, deadline, queue);
  const stop = await drain(queue, visit, options.signal);
  if (stop) return stop;
  if (Date.now() >= deadline) return "shift_end";
  await preflightQueue(options, queue, journal, deadline);
  for (const item of queue) {
    const resumed = item.priority < 2;
    if (resumed && !item.revisit && item.part.data?.endReason !== "complete") continue;
    if (item.part.data && progress.completed >= options.limit) return "max_batches";
    const reason = await visit(item, resumed ? "continue" : "start");
    if (reason) return reason;
  }
  return queue.every(({ part }) => part.error || part.data?.endReason === "misconfigured")
    ? "misconfigured"
    : "complete";
}
async function runNight(
  options: NightOptions,
  progress: Progress,
  journal: Journal,
  deadline: number,
): Promise<Summary> {
  const { config, signal } = options;
  const queue = await Promise.all(
    config.targets.map((target) => queuedTarget(options, target, journal)),
  );
  const parts = queue.map(({ part }) => part);
  progress.tokens = parts.reduce((sum, p) => sum + (p.data?.numbers.tokensUsed ?? 0), 0);
  try {
    return { parts, endReason: await work(options, progress, journal, deadline, queue) };
  } catch (error) {
    if (error instanceof Misconfiguration) {
      for (const part of parts) part.error = error.message;
      return { endReason: "misconfigured", parts };
    }
    if (!(error instanceof ShiftEnded) && !signal.aborted) throw error;
    return { endReason: signal.aborted ? "interrupted" : "shift_end", parts };
  }
}
export async function start(options: NightOptions) {
  const { state, config, local, output } = options;
  if (!local && !process.env.GITHUB_TOKEN)
    throw new Misconfiguration("GITHUB_TOKEN is required for a live shift");
  const common = sqliteState(state);
  try {
    const identity = hash(JSON.stringify({ config, local }));
    if (common.get("config") && common.get("config") !== identity)
      throw new Misconfiguration("Shift configuration changed; choose another shift id");
    common.put("config", identity);
    const deadline = common.get<number>("deadline") ?? Date.now() + options.hours * 3600000;
    common.put("deadline", deadline);
    const journal = fileJournal(output);
    await sweepTemporary(state, /^\.doctor-[a-zA-Z0-9]{6}$/, journal);
    const progress = { tokens: 0, tokenBudget: config.tokenBudget, completed: 0, common };
    const summary = await runNight(options, progress, journal, deadline);
    await journal.append(shiftEvent("end_shift", summary.endReason));
    await journal.append(shiftEvent("summary", "reported", { report: JSON.stringify(summary) }));
    report(output, summary);
    if (summary.endReason === "misconfigured") return 2;
    return summary.endReason === "unexpected_errors" ? 1 : 0;
  } finally {
    common.close();
  }
}
