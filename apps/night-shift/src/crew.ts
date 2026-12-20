import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  fileJournal,
  githubForge,
  gitWorkbench,
  prepareWitness,
  type readTarget,
  sonarGate,
  type sqliteState,
  stopTypist,
  tirionTypist,
  witnessCli,
} from "@night-typist/adapters";
import type { Journal, JournalEvent, StoredBatch } from "@night-typist/application";
import { hash, localServices, prepareLocal } from "./local.ts";
export type Config = ReturnType<typeof readTarget>;
export type ShiftOptions = {
  id: string;
  state: string;
  output: string;
  config: Config;
  local: boolean;
  hours: number;
  limit: number;
  signal: AbortSignal;
};
export type Crew = Awaited<ReturnType<typeof createCrew>>;
export type Store = ReturnType<typeof sqliteState>;
function faults({ local, state }: ShiftOptions) {
  const point = local ? process.env.NIGHT_TYPIST_CRASH_AT : undefined;
  const marker = join(state, `crashed-${hash(point ?? "")}`);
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
  if (!local && !token) throw new Error("GITHUB_TOKEN is required for a live shift");
  const identity = hash(JSON.stringify({ config, local }));
  const saved = store.get<string>("target");
  if (saved && saved !== identity)
    throw new Error("Shift configuration changed; choose another shift id");
  store.put("target", identity);
  const remote = local
    ? await prepareLocal(state, config.base, config.recordings)
    : `https://github.com/${config.fork}.git`;
  const workbench = await gitWorkbench(state, remote, config.base, config.email, token);
  for (const { worktree } of workbench.entries()) await stopTypist(state, worktree);
  await workbench.restore();
  const external = local
    ? localServices(state, config.base, workbench, inject, armed)
    : {
        ...services(
          { ...config, witnessProject: await prepareWitness(state, config.witnessProject) },
          workbench.repo,
          token ?? "",
        ),
        typist: tirionTypist(state),
      };
  const journal: Journal = fileJournal(output);
  mkdirSync(join(output, "certificates"), { recursive: true });
  return {
    ...options,
    ...external,
    workbench,
    store,
    ledger: store,
    journal,
    inject,
    hasher: { hash },
    clock: { now: () => new Date().toISOString() },
  };
}
