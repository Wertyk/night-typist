import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  fileJournal,
  Misconfiguration,
  type ShiftConfig,
  sqliteState,
  type Target,
} from "@night-typist/adapters";
import {
  type Journal,
  type MorningFacts,
  type ReportData,
  reportSnapshot,
} from "@night-typist/application";
import type { Active } from "./actions.ts";
import { createCrew, type ShiftOptions, shiftEvent } from "./crew.ts";
import { preflight } from "./doctor.ts";
import { type Progress, runTarget } from "./index.ts";
import { hash } from "./local.ts";
import { finishMorning, snapshot } from "./morning.ts";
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
async function library(
  options: NightOptions,
  config: Target,
  progress: Progress,
  journal: Journal,
  deadline: number,
) {
  const state = join(options.state, config.name);
  mkdirSync(state, { recursive: true });
  const store = sqliteState(state);
  try {
    const crew = await createCrew(
      { ...options, state, config, deadline, journal: scoped(journal, config.name) },
      store,
    );
    return await runTarget(crew, progress);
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
async function work(options: NightOptions, progress: Progress, journal: Journal, deadline: number) {
  const queue = await Promise.all(
    options.config.targets.map((target) => queuedTarget(options, target, journal)),
  );
  const parts = queue.map(({ part }) => part);
  progress.tokens = parts.reduce((sum, p) => sum + (p.data?.numbers.tokensUsed ?? 0), 0);
  queue.sort((a, b) => a.priority - b.priority);
  let endReason = "complete";
  async function visit(item: (typeof queue)[number]) {
    const { target, part } = item;
    // startNext adds this target's durable spend. Replace its contribution on a revisit.
    progress.tokens -= part.data?.numbers.tokensUsed ?? 0;
    try {
      if ("error" in target) throw new Misconfiguration(target.error);
      const data = await library(options, target, progress, journal, deadline);
      if (data.blind && !item.revisit) queue.push({ ...item, revisit: true });
      part.data = data;
      if (data.endReason !== "misconfigured") endReason = data.endReason ?? "complete";
    } catch (error) {
      if (error instanceof ShiftEnded) {
        endReason = "shift_end";
        return;
      }
      if (!(error instanceof Misconfiguration)) throw error;
      part.error = error.message;
      console.error(`${target.name}: ${error.message}`);
      await journal.append(shiftEvent("misconfigured", error.message, { target: target.name }));
    } finally {
      progress.tokens += part.data?.numbers.tokensUsed ?? 0;
    }
  }
  for (const item of queue) {
    if (endReason !== "complete") break;
    if (item.part.data && progress.completed >= options.limit) {
      endReason = "max_batches";
      break;
    }
    await visit(item);
  }
  if (parts.every((p) => p.error || p.data?.endReason === "misconfigured"))
    endReason = "misconfigured";
  return { parts, endReason };
}
async function runNight(
  options: NightOptions,
  progress: Progress,
  journal: Journal,
  deadline: number,
): Promise<Summary> {
  const { config, local, state, signal } = options;
  try {
    const checked = local
      ? config
      : await preflight(
          config,
          state,
          retryOutages(journal, signal, () => deadline),
          { signal, deadline },
        );
    return await work({ ...options, config: checked }, progress, journal, deadline);
  } catch (error) {
    if (error instanceof Misconfiguration)
      return {
        endReason: "misconfigured",
        parts: config.targets.map((t) => ({ name: t.name, error: error.message })),
      };
    if (!(error instanceof ShiftEnded) && !signal.aborted) throw error;
    return {
      endReason: signal.aborted ? "interrupted" : "shift_end",
      parts: config.targets.map((t) => ({ name: t.name })),
    };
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
    common.put(
      "opinionTargets",
      config.targets.filter((t) => "stubs" in t && t.stubs),
    );
    const deadline = common.get<number>("deadline") ?? Date.now() + options.hours * 3600000;
    common.put("deadline", deadline);
    const journal = fileJournal(output);
    const pending = common.get<MorningFacts>("finishing");
    if (pending) return await finishMorning(output, pending, common, journal, local);
    const starts = (await journal.list()).some((e) => e.step === "start_shift");
    const targets = config.targets.map((t) =>
      "project" in t ? { name: t.name, project: t.project } : { name: t.name },
    );
    await journal.append(
      shiftEvent("start_shift", starts ? "resumed" : "started", {
        targets: JSON.stringify(targets),
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    );
    const progress = { tokens: 0, tokenBudget: config.tokenBudget, completed: 0, common };
    const summary = await runNight(options, progress, journal, deadline);
    const errors = summary.parts.flatMap((p) =>
      p.error ? [{ name: p.name, error: p.error }] : [],
    );
    await journal.append(
      shiftEvent("end_shift", summary.endReason, { errors: JSON.stringify(errors) }),
    );
    const { facts } = snapshot(output, state, options.id);
    return await finishMorning(output, facts, common, journal, local);
  } finally {
    common.close();
  }
}
