import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { git, type Recording, readJson, writeJson } from "@night-typist/adapters";
import type { Observer } from "./crew.ts";
import { type Counts, key, type Point, resumeText } from "./judge-proof.ts";
import { stopRecorded } from "./replay.ts";

function files(dir: string) {
  return existsSync(dir) ? readdirSync(dir) : [];
}
// Setup and worker processes need scratch space before the first checkpoint
// and across a fresh replay. It never contains shift evidence.
const scratch = ".tmp";
export function judgeTemp(root: string) {
  let dir = resolve(root);
  for (const name of [".local", "judge", scratch]) {
    dir = join(dir, name);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const info = lstatSync(dir);
    const forbidden = name === scratch ? 0o077 : 0o022;
    if (!info.isDirectory() || info.uid !== process.getuid?.() || info.mode & forbidden)
      throw new Error("Expected a private judge temporary directory");
  }
  return dir;
}
function stateFiles(dir: string) {
  return files(dir).filter((name) => name !== scratch);
}
function starts(state: string) {
  const dir = join(state, "typist-runs");
  return files(dir).map((name) => key(readJson(join(dir, name))));
}
// Do not use the shift's journal, receipts or even the forge's mirror of Git
// writes. The child records its own starts; only PR creation belongs to the forge.
export async function observe(state: string, base: string): Promise<Counts> {
  const remote = join(state, "remote.git"),
    log = join(state, "effects.json");
  const opens = existsSync(log)
    ? readJson<{ opens: string[] }>(log).opens.map((n) => n.slice(3))
    : [];
  const refs = await git(remote, "for-each-ref", "--format=%(refname)", "refs/heads/nt/");
  const pushes = [];
  for (const ref of refs.split("\n").filter(Boolean)) {
    const changes = await git(
      remote,
      "reflog",
      "show",
      "--format=#%(trailers:key=Attempt,valueonly,separator=)",
      ref,
    );
    for (const n of changes.split("\n").filter(Boolean))
      pushes.push(`${ref.slice("refs/heads/nt/".length)}${n}`);
  }
  const history = await git(
    remote,
    "log",
    "--first-parent",
    "--format=#%(trailers:key=Batch,valueonly,separator=)",
    `refs/heads/${base}`,
  );
  return {
    runs: starts(state),
    pushes,
    opens,
    merges: history
      .split("\n")
      .slice(0, -1)
      .map((entry) => entry.slice(1)),
  };
}

type Progress = {
  done: boolean;
  current: Point | null;
  cuts: Point[];
  finished: Point[];
  starts: number;
  target: string;
  orphans: string[];
};
function stopped(path: string) {
  console.log(`Stopped orphaned Typist: ${basename(path)}`);
}
async function clear(dir: string, output: string, previous: Progress) {
  if (basename(previous.target) !== previous.target || !/^\w/.test(previous.target))
    throw new Error("Invalid saved target");
  const state = join(dir, previous.target);
  for (const name of files(join(state, "trees"))) {
    await stopRecorded(state, join(state, "trees", name), stopped);
  }
  for (const name of stateFiles(dir))
    if (name !== "shift.lock" && name !== "plug.json")
      rmSync(join(dir, name), { recursive: true, force: true });
  rmSync(output, { recursive: true, force: true });
}
export const localTime = new Intl.DateTimeFormat("en-GB", {
  timeStyle: "medium",
  hourCycle: "h23",
});
function describe(p: Point, recording: Recording) {
  const row = recording.batches.find((b) => b.batchId === p.batchId);
  const attempt = row?.attempts[p.attempt - 1];
  const details: Record<string, string> = {
    facts: row?.file ?? "",
    dispatch: attempt?.pullRequest ?? "",
    annotate: "recorded Typist edit",
    certify: "Witness: AST, mypy, pytest + recorder",
    publish: "local push and pull request",
    await_gate: `recorded SonarQube: ${attempt?.gate?.status}`,
    merge: "local squash merge",
  };
  return `${localTime.format()} ${p.step.padEnd(13)} ${p.batchId}  attempt ${p.attempt}  ${details[p.step] ?? ""}`.trimEnd();
}
export async function track(dir: string, output: string, recording: Recording, fresh: boolean) {
  const file = join(dir, "plug.json"),
    target = recording.target.name,
    state = join(dir, target);
  const previous = existsSync(file) ? readJson<Progress>(file) : null;
  if (
    !previous &&
    stateFiles(dir).some((f) => !f.startsWith("shift.lock") && f !== "plug.json.tmp")
  )
    throw new Error("Not a judge shift; refusing to overwrite it");
  const reset = fresh || previous?.done;
  if (previous && reset) await clear(dir, output, previous);
  const progress: Progress =
    previous && !reset
      ? previous
      : { done: false, current: null, cuts: [], finished: [], starts: 0, target, orphans: [] };
  const save = () => writeJson(file, progress);
  if (previous && !reset) {
    const saved = join(dir, previous.target, "answers.json");
    if (
      target !== previous.target ||
      (existsSync(saved) && JSON.stringify(recording) !== JSON.stringify(readJson(saved)))
    )
      throw new Error("Recording changed; use --fresh");
    const { current, finished } = progress;
    console.log(resumeText(current, finished));
    if (current) {
      const interrupted = current.step === "annotate" && starts(state).length > progress.starts;
      progress.cuts.push({ ...current, interrupted });
      progress.current = null;
    }
  }
  save();
  const observer: Observer = {
    stopped(path) {
      progress.orphans.push(basename(path));
      save();
      stopped(path);
    },
    begin(step, batchId, attempt) {
      const p = { step, batchId, attempt };
      if (step === "annotate") progress.starts = starts(state).length;
      progress.current = p;
      save();
      const last = progress.finished.at(-1);
      if (last && last.batchId !== batchId) console.log("");
      console.log(describe(p, recording));
      if (process.env.JUDGE_WORKER && (step === "annotate" || step === "certify"))
        process.send?.(p);
    },
    checkpoint() {
      if (!progress.current) return;
      progress.finished.push(progress.current);
      progress.current = null;
      save();
    },
    async exposed() {
      // Make the lost-receipt window visible even on fast local storage.
      if (process.env.JUDGE_WORKER) process.send?.(progress.current);
      await wait(1200);
    },
  };
  return {
    observer,
    state,
    cuts: progress.cuts,
    complete() {
      progress.done = true;
      save();
    },
  };
}
