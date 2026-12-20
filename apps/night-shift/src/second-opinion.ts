import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  acquireLock,
  compareStubs,
  git,
  mergedHints,
  opinionTargets,
  readJournal,
  readJson,
  readOpinion,
  readShift,
  readShiftState,
  remoteGit,
  type Target,
  writeJson,
} from "@night-typist/adapters";
import type { JournalEvent, MorningFacts, Shift, StoredBatch } from "@night-typist/application";

const validSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
function history(state: string, name: string, id: string) {
  const dir = join(state, name);
  const repo = [join(dir, "repo"), join(dir, "repo.git")].find((p) => existsSync(p));
  const stored = existsSync(join(dir, "state.sqlite"))
    ? readShiftState(dir, (get, batches) => ({
        base: get<Shift>(`plan:${id}`)?.baseSha,
        batches: batches(),
      }))
    : null;
  const merged = new Map(
    stored?.batches.filter((b) => b.state === "merged").map((b) => [b.batchId, b]),
  );
  return { dir, repo, merged, base: stored?.base };
}
function receipt(batch: StoredBatch) {
  return (
    batch.pullRequest?.mergeReceipt ??
    batch.attempts.at(-1)?.merge?.receipt ??
    batch.pullRequest?.headSha
  );
}
function lastMerge(events: JournalEvent[], name: string, merged: Map<string, StoredBatch>) {
  const latest = events.findLast(
    (e) => e.evidence.target === name && e.outcome === "merged" && e.batch && merged.has(e.batch),
  );
  const batch = latest?.batch ? merged.get(latest.batch) : undefined;
  if (!batch && merged.size) throw new Error(`Missing merge order for ${name}`);
  return batch && receipt(batch);
}
function targets(root: string, state: string, id: string, config?: string) {
  if (!config && existsSync(join(state, "state.sqlite"))) {
    const saved = readShiftState(state, (get) => get<unknown>("opinionTargets"));
    if (saved) return opinionTargets.parse(saved);
  }
  const shift = readShift(resolve(root, config ?? `shifts/${id}.json`));
  return shift.targets.filter((t): t is Target => "stubs" in t && !!t.stubs);
}
async function compareTarget(root: string, id: string, target: Target, events: JournalEvent[]) {
  const { name } = target;
  const { dir, repo, base, merged } = history(join(root, ".local", id), name, id);
  if (!merged.size) return;
  const head = lastMerge(events, name, merged);
  if (!repo || !base || !validSha.test(base) || !head || !validSha.test(head))
    throw new Error(`Missing plan or merge for ${name}`);
  const tmp = mkdtempSync(join(dir, "compare-"));
  try {
    const checkout = join(tmp, "repo");
    await git(tmp, "clone", "--local", "--shared", "--no-checkout", "--", repo, checkout);
    // The final squash can be newer than the shift's last fetch. Fetch only
    // that receipt in the private copy, never move the original checkout.
    try {
      await git(checkout, "cat-file", "-e", `${head}^{commit}`);
    } catch {
      await remoteGit(
        checkout,
        process.env.GITHUB_TOKEN ?? "",
        "fetch",
        `https://github.com/${target.fork}.git`,
        head,
      );
    }
    await git(checkout, "checkout", "--detach", head);
    const opinion = await compareStubs(root, target, checkout, base, head);
    const dest = join(root, "runs", id, "second-opinion");
    mkdirSync(dest, { recursive: true });
    writeJson(join(dest, `${name}.json`), opinion);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
export async function secondOpinion(root: string, id: string, config?: string) {
  const state = join(root, ".local", id);
  if (!existsSync(state)) throw new Error("Unknown shift");
  const release = acquireLock(state);
  try {
    const { events, torn } = readJournal(join(root, "runs", id));
    if (torn || events.at(-1)?.step !== "summary") throw new Error("Expected a finished shift");
    for (const target of targets(root, state, id, config))
      await compareTarget(root, id, target, events);
  } finally {
    release();
  }
}

// A frozen summary can predate per-place certificates. Read immutable blobs,
// never the working tree; absent history is unknown rather than zero.
async function recoverCounts(
  lib: MorningFacts["libraries"][number],
  source: ReturnType<typeof history>,
) {
  if (!source.repo) return;
  for (const row of lib.rows) {
    if (!row.merged || !row.certificate || row.newHints !== undefined) continue;
    const batch = source.merged.get(row.batchId);
    const head = batch ? receipt(batch) : row.certificate;
    if (!head || !validSha.test(head)) continue;
    try {
      Object.assign(row, await mergedHints(source.repo, row.file, head));
    } catch {
      console.warn(`Could not count hints for ${lib.name} at ${head.slice(0, 8)}.`);
    }
  }
}
export async function enrichReport(output: string, state: string, id: string, facts: MorningFacts) {
  const { events } = readJournal(output);
  for (const lib of facts.libraries) {
    if (!/^[a-zA-Z0-9][\w.-]*$/.test(lib.name)) continue;
    const source = history(state, lib.name, id);
    await recoverCounts(lib, source);
    const path = join(output, "second-opinion", `${lib.name}.json`);
    if (events.at(-1)?.step !== "summary" || !existsSync(path)) continue;
    const data = readOpinion(readJson(path));
    if (source.base && data.base !== source.base) continue;
    if (source.merged.size && data.head !== lastMerge(events, lib.name, source.merged)) continue;
    lib.opinion = data;
  }
}
