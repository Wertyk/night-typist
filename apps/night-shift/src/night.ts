import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  atomicWrite,
  fileJournal,
  Misconfiguration,
  publicText,
  type ShiftConfig,
  sqliteState,
  type Target,
} from "@night-typist/adapters";
import { type Journal, type ReportData, renderReport } from "@night-typist/application";
import { createCrew, type ShiftOptions, shiftEvent } from "./crew.ts";
import { preflight } from "./doctor.ts";
import { type Progress, runTarget } from "./index.ts";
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
    if (!data) return `## ${name}\n\n${error ? `misconfigured: ${error}` : "Not started"}\n`;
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
async function work(options: NightOptions, progress: Progress, journal: Journal, deadline: number) {
  const parts: Part[] = [];
  let endReason = "complete";
  for (const target of options.config.targets) {
    const part: Part = { name: target.name };
    parts.push(part);
    if (endReason !== "complete") continue;
    try {
      if ("error" in target) throw new Misconfiguration(target.error);
      const data = await library(options, target, progress, journal, deadline);
      part.data = data;
      progress.tokens += data.numbers.tokensUsed;
      if (data.endReason !== "misconfigured") endReason = data.endReason ?? "complete";
    } catch (error) {
      if (error instanceof ShiftEnded) {
        endReason = "shift_end";
        continue;
      }
      if (!(error instanceof Misconfiguration)) throw error;
      part.error = error.message;
      console.error(`${target.name}: ${error.message}`);
      await journal.append(shiftEvent("misconfigured", error.message, { target: target.name }));
    }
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
    const deadline = common.get<number>("deadline") ?? Date.now() + options.hours * 3600000;
    common.put("deadline", deadline);
    const journal = fileJournal(output);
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
