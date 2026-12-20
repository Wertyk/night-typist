import { fork } from "node:child_process";
import { randomInt } from "node:crypto";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  acquireLock,
  fileJournal,
  managedPython,
  missingPython,
  processInspectionEnv,
  type Recording,
  readRecording,
} from "@night-typist/adapters";
import { childEnv, command, withShiftTemp } from "@night-typist/adapters/process";
import { shiftEvent } from "./crew.ts";
import { localTime, observe, track } from "./judge-evidence.ts";
import { audit, expected, key, type Point, schedule } from "./judge-proof.ts";
import { start } from "./night.ts";

export { observe };

import { banner } from "./replay.ts";

const witnessProject = resolve(import.meta.dirname, "../../../witness");
export function requirements(node: number, uv: boolean) {
  if (node < 26) return "Install Node.js 26 or newer (nvm install 26).";
  if (!uv) return "Install uv (brew install uv or pipx install uv).";
  return null;
}
async function prepare(target: Recording["target"]) {
  const version = await command("uv", ["--version"], witnessProject);
  if (version.refused) throw new Error(version.stderr);
  const missing = requirements(Number.parseInt(process.versions.node, 10), version.code === 0);
  if (missing) throw new Error(missing);
  const versions = missingPython(target, await managedPython(witnessProject, childEnv().TMPDIR));
  if (versions.length) {
    console.log(
      `The Witness imports the module on every promised Python: downloading ${versions.join(", ")} with uv, about ${versions.length * 30} MB, once.`,
    );
    const install = await command("uv", ["python", "install", ...versions], witnessProject, {}, 0);
    if (install.code !== 0)
      throw new Error(
        `Could not download Python ${versions.join(", ")}: ${install.stderr.trim()}\nRetry with uv python install ${versions.join(" ")}.`,
      );
  }
  console.log("Preparing the Witness (uv sync --frozen). The first run downloads Python packages.");
  const sync = await command("uv", ["sync", "--frozen"], witnessProject, {}, 0);
  if (sync.code !== 0) throw new Error(`Witness setup failed: ${sync.stderr.trim()}`);
}
function integer(value: string, min: number) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > 0xffffffff)
    throw new Error(`Expected an integer >= ${min}`);
  return n;
}
async function childRun(root: string, fresh: boolean, cut?: Point & { delay: number }) {
  const child = fork(join(import.meta.dirname, "judge.ts"), fresh ? ["--fresh"] : [], {
    cwd: root,
    execArgv: [],
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: childEnv().TMPDIR,
      ...processInspectionEnv(),
      JUDGE_WORKER: "1",
    },
  });
  let timer: NodeJS.Timeout | undefined;
  child.on("message", (p: Point) => {
    if (!timer && p.step === cut?.step && key(p) === key(cut)) {
      timer = setTimeout(() => {
        child.kill("SIGKILL");
      }, cut.delay);
    }
  });
  const [code, signal] = await once(child, "exit");
  clearTimeout(timer);
  if (cut && (!timer || signal !== "SIGKILL"))
    throw new Error(`Missed automatic cut at ${cut.step} (${key(cut)})`);
  return code ?? 1;
}
async function auto(root: string, data: Recording, n: number, seed: number) {
  console.log(
    `Automatic SIGKILL × ${n}, seed ${seed}. Repeat: pnpm judge:plug --auto ${n} --seed ${seed}`,
  );
  const plan = schedule(data.batches, n, seed);
  for (const [i, cut] of plan.entries()) {
    console.log(`Cut ${i + 1}/${n}: ${cut.step} (${cut.batchId}, attempt ${cut.attempt})`);
    await childRun(root, i === 0, cut);
  }
  return childRun(root, false);
}
async function play(root: string, recordings: string, data: Recording, fresh: boolean) {
  const state = resolve(root, ".local/judge"),
    output = resolve(root, "runs/judge");
  const release = acquireLock(state);
  try {
    const run = await track(state, output, data, fresh);
    await fileJournal(output).append(shiftEvent("replay", banner.join(" ")));
    const target = { ...data.target, recordings, witnessProject, email: "", gateTimeoutMs: 300000 };
    const code = await start({
      state,
      output,
      id: "judge",
      config: { targets: [target], tokenBudget: Number.MAX_SAFE_INTEGER },
      local: true,
      signal: new AbortController().signal,
      hours: 24 * 365,
      limit: Number.MAX_SAFE_INTEGER,
      observer: run.observer,
    });
    const table = audit(expected(data.batches), await observe(run.state, target.base), run.cuts);
    console.log(table.text);
    if (code || !table.ok) return 1;
    run.complete();
    return 0;
  } finally {
    release();
  }
}
export async function judge(args: string[], root = process.cwd()) {
  const { values } = parseArgs({
    args,
    options: { fresh: { type: "boolean" }, auto: { type: "string" }, seed: { type: "string" } },
  });
  const n = values.auto === undefined ? 0 : integer(values.auto, 1);
  const seed = values.seed === undefined ? randomInt(2 ** 32) : integer(values.seed, 0);
  if (!n && values.seed !== undefined) throw new Error("Use --seed with --auto");
  console.log(banner.join("\n"));
  console.log(`Local time: ${localTime.resolvedOptions().timeZone}`);
  if (!n)
    console.log(
      `Pull the plug: Ctrl+C in this window or kill -9 ${process.pid} from another. No cleanup. Restart with pnpm judge:plug.`,
    );
  return await withShiftTemp(root, "judge", async () => {
    const file = resolve(root, "shifts/judge/recording.json"),
      data = readRecording(file);
    if (!process.send || !process.env.JUDGE_WORKER) await prepare(data.target);
    console.log(`Replay of ${data.shift}, ${data.target.fork} (${data.startedAt.slice(0, 10)}).`);
    if (data.batches.some((b) => b.briefSource === "selection"))
      console.log(
        "Original Dispatcher wording unavailable: briefs reconstructed from recorded selections.",
      );
    if (n) return auto(root, data, n, seed);
    return play(root, file, data, !!values.fresh);
  });
}
