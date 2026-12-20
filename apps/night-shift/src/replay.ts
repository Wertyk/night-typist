import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  type gitWorkbench,
  pidFile,
  type Recording,
  stopTypist,
  superviseTypist,
  witnessCli,
} from "@night-typist/adapters";
import type { CodeTypist, QualityGate } from "@night-typist/application";
import type { Active } from "./actions.ts";
import type { ShiftOptions, Store } from "./crew.ts";

export const banner = [
  "Local replay — recorded night shift, no keys. Not a live run.",
  "Real: Omega, checkpoints, supervised Typist process, Witness (AST, mypy, pytest + recorder).",
  "Real Git: clone, worktrees, commits, pushes and squash merges to a private bare repo. Local PR log replaces GitHub.",
  "Recorded: agent choices, Typist patches and SonarQube verdicts. Original PRs are linked in recording.json.",
];

export async function stopRecorded(state: string, path: string, stopped?: (path: string) => void) {
  const file = pidFile(state, { path });
  if (!existsSync(file)) return;
  const pid = readFileSync(file, "utf8");
  writeFileSync(`${file}.stop`, pid);
  for (let i = 0; i < 20; i++) {
    await wait(40);
    if (existsSync(`${file}.stopped`) && readFileSync(`${file}.stopped`, "utf8") === pid) {
      stopped?.(path);
      rmSync(file, { force: true });
      break;
    }
  }
  await stopTypist(state, { path }, stopped);
  for (const suffix of [".stop", ".stopped"]) rmSync(file + suffix, { force: true });
}

// A selection from the middle of a night already has plan ids. Re-planning
// from the bundle would hash later trees and include unrelated work.
export async function replayServices(
  options: ShiftOptions,
  store: Store,
  bench: Awaited<ReturnType<typeof gitWorkbench>>,
  recording: Recording,
) {
  const { state, id, config } = options;
  const { batches, target } = recording;
  if (!(await store.loadPlan(id))) {
    await store.savePlan(
      { id, startedAt: new Date().toISOString(), planned: batches.length, parked: 0 },
      batches.map(({ batchId, file, functions }) => ({
        batchId,
        file,
        functions,
        state: "planned",
        attempts: [],
        pullRequest: null,
        decision: null,
        note: null,
      })),
    );
  }
  const witness = witnessCli({
    ...target,
    repo: bench.repo,
    witnessProject: config.witnessProject,
  });
  const logs = join(state, "typist-runs");
  mkdirSync(logs, { recursive: true });
  const typist: CodeTypist = {
    stop: (tree) => stopTypist(state, tree),
    async run(_brief, tree) {
      const run = bench.entries().find((r) => r.worktree.path === tree.path);
      if (!run) throw new Error("Unregistered tree");
      const {
        batch: { batchId, file },
        attempt,
      } = run;
      const row = batches.find((b) => b.batchId === batchId)?.attempts[attempt - 1];
      if (!row) throw new Error(`Missing edit for ${batchId} attempt ${attempt}`);
      const log = join(logs, `${basename(tree.path)}.json`);
      const result = await superviseTypist(
        state,
        tree,
        JSON.stringify({ batchId, file, attempt, patch: row.patch }),
        process.execPath,
        [join(import.meta.dirname, "recorded-typist.ts"), pidFile(state, tree), log, tree.path],
        {
          PATH: process.env.PATH ?? "/usr/bin:/bin",
          HOME: state,
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: "/dev/null",
        },
      );
      if (result.exitCode !== 0)
        throw new Error(`Recorded Typist failed for ${batchId}: ${result.stderr}`);
      return { kind: "complete", tokensUsed: 0, message: "Recorded edit" };
    },
  };
  function gate() {
    const active = store.get<Active>("active");
    if (active)
      return batches.find((b) => b.batchId === active.batchId)?.attempts[active.attempt - 1]?.gate;
    return null;
  }
  const qualityGate: QualityGate = {
    async baselineIssues(file) {
      return gate()?.oldIssues.filter((i) => i.file === file) ?? [];
    },
    async gate() {
      const answer = gate();
      if (!answer) throw new Error("No recorded gate for this attempt");
      return { status: answer.status, issues: [...answer.oldIssues, ...answer.newIssues] };
    },
  };
  return { witness, surveyor: witness, typist, qualityGate };
}
