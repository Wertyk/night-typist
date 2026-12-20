import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  Ambiguous,
  checkWitness,
  fileJournal,
  githubForge,
  gitWorkbench,
  Misconfiguration,
  sonarGate,
  type sqliteState,
  stopTypist,
  sweepTemporary,
  type Target,
  tirionTypist,
  witnessCli,
} from "@night-typist/adapters";
import type { Journal, JournalEvent, StoredBatch } from "@night-typist/application";
import { hash, localServices, prepareLocal } from "./local.ts";
import { retryOutages } from "./outages.ts";
import { replayServices, stopRecorded } from "./replay.ts";
export type Config = Target;
export type Observer = {
  begin: (step: string, batchId: string, attempt: number) => void;
  checkpoint: () => void;
  exposed: () => Promise<void>;
  stopped: (path: string) => void;
};
export type ShiftOptions = {
  id: string;
  state: string;
  output: string;
  config: Config;
  local: boolean;
  hours: number;
  limit: number;
  signal: AbortSignal;
  journal?: Journal;
  deadline?: number;
  observer?: Observer;
};
export type Crew = Awaited<ReturnType<typeof createCrew>>;
export type Store = ReturnType<typeof sqliteState>;
function faults({ local, state, config }: ShiftOptions) {
  const raw = local ? process.env.NIGHT_TYPIST_CRASH_AT : undefined;
  const point = raw?.startsWith(`${config.name}/`) ? raw.slice(config.name.length + 1) : raw;
  const marker = join(state, "..", `crashed-${hash(raw ?? "")}`);
  const armed = (name: string) => name === point && !existsSync(marker);
  function inject(name: string) {
    if (!armed(name)) return;
    writeFileSync(marker, name, { flush: true });
    process.kill(process.pid, "SIGKILL");
  }
  return { armed, inject };
}
function services(config: Config, repo: string, token: string) {
  const witness = witnessCli({ ...config, repo });
  return {
    witness,
    surveyor: witness,
    qualityGate: sonarGate(config.project, config.base),
    forge: githubForge({ ...config, repo, token }),
  };
}
export function shiftEvent(
  step: string,
  outcome: string,
  evidence: Record<string, string> = {},
): JournalEvent {
  return { type: "shift", step, outcome, batch: null, attempt: null, evidence };
}
export function event(
  batch: StoredBatch,
  step: string,
  outcome: string,
  evidence: Record<string, string> = {},
): JournalEvent {
  return {
    type: "batch",
    batch: batch.batchId,
    attempt: batch.attempts.length || null,
    step,
    outcome,
    evidence,
  };
}
export async function createCrew(options: ShiftOptions, store: Store) {
  const { local, state, output, config } = options;
  const { armed, inject } = faults(options);
  const token = local ? "" : process.env.GITHUB_TOKEN;
  if (!local && !token) throw new Misconfiguration("GITHUB_TOKEN is required for a live shift");
  const identity = hash(JSON.stringify({ config, local }));
  const saved = store.get<string>("target");
  if (saved && saved !== identity)
    throw new Error("Shift configuration changed; choose another shift id");
  store.put("target", identity);
  const journal: Journal = options.journal ?? fileJournal(output);
  const { remote, recording } = local
    ? await prepareLocal(state, config.base, config.recordings, journal)
    : { remote: `https://github.com/${config.fork}.git`, recording: null };
  const end =
    options.deadline ??
    Date.parse((await store.loadPlan(options.id))?.startedAt ?? new Date().toISOString()) +
      options.hours * 3600000;
  // Allow a bounded outage recovery window for work already under way.
  // A retry must reach the ledger lookup even when the reply was lost at cutoff.
  const recoveryEnd = Math.max(end, Date.now()) + config.gateTimeoutMs;
  const retryStep = retryOutages(
    journal,
    options.signal,
    (step) =>
      step === "verify_merge" || store.get("active") || store.pending().length ? recoveryEnd : end,
    local ? async () => {} : undefined,
  );
  const retry: typeof retryStep = (step, action) =>
    retryStep(step, async () => {
      try {
        return await action();
      } catch (error) {
        if (error instanceof Ambiguous) inject("ambiguous:during");
        throw error;
      }
    });
  const workbench = await retry("clone", () =>
    gitWorkbench(state, remote, config.base, config.email, token, journal),
  );
  for (const { worktree } of workbench.entries()) {
    if (recording) await stopRecorded(state, worktree.path, options.observer?.stopped);
    else await stopTypist(state, worktree, undefined, journal);
  }
  await sweepTemporary(state, /^home-[a-zA-Z0-9]{6}$/, journal);
  await workbench.restore();
  const external = local
    ? localServices(
        state,
        config.base,
        workbench,
        inject,
        armed,
        !!recording,
        options.observer?.exposed,
      )
    : {
        ...services(
          { ...config, witnessProject: checkWitness(config.witnessProject) },
          workbench.repo,
          token ?? "",
        ),
        typist: tirionTypist(state, config, journal),
      };
  mkdirSync(join(output, "certificates"), { recursive: true });
  return {
    ...options,
    ...external,
    ...(recording ? await replayServices(options, store, workbench, recording) : {}),
    recording,
    workbench,
    store,
    ledger: store,
    journal,
    retry,
    end,
    recoveryEnd,
    inject,
    failAgent: (step: string) =>
      ["before", "during", "after"].some((p) => armed(`${step}_fallback:${p}`)),
    hasher: { hash },
    clock: { now: () => new Date().toISOString() },
  };
}
