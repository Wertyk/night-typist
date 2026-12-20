import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  acquireLock,
  Misconfiguration,
  readJson,
  readShift,
  recordShift,
} from "@night-typist/adapters";
import { withShiftTemp } from "@night-typist/adapters/process";
import { doctor } from "./doctor.ts";
import { snapshot, writeMorning } from "./morning.ts";
import { start } from "./night.ts";
import { recoverOpenings } from "./opening-survey.ts";
import { banner } from "./replay.ts";
import { enrichReport, secondOpinion } from "./second-opinion.ts";

function number(value: string | undefined, defaultValue: number) {
  if (value === undefined) return defaultValue;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Expected a positive number");
  return n;
}
function localBanner(config: ReturnType<typeof readShift>, root: string, state: string) {
  const bundled = config.targets.some((t) => {
    if (!("recordings" in t) || !t.recordings) return false;
    const cached = join(state, t.name, "answers.json");
    const path = existsSync(cached) ? cached : resolve(root, t.recordings);
    return !Array.isArray(readJson(path));
  });
  return bundled ? banner.join("\n") : "Local mode: answers are recorded. No network or keys.";
}
function shiftId(id: string) {
  if (!/^[a-zA-Z0-9][\w.-]*$/.test(id)) throw new Error("Invalid shift id");
  return id;
}
async function recordCommand(args: string[], root: string) {
  const { values } = parseArgs({
    args,
    options: {
      shift: { type: "string" },
      config: { type: "string" },
      target: { type: "string" },
      batches: { type: "string" },
      out: { type: "string" },
    },
  });
  if (!values.shift || !values.target || !values.batches || !values.out)
    throw new Error(
      "Expected record --shift <id> --target <name> --batches <ids> --out <directory>",
    );
  await recordShift({
    root,
    id: shiftId(values.shift),
    name: values.target,
    ids: values.batches.split(","),
    out: resolve(root, values.out),
    config: values.config,
  });
  return 0;
}
export async function main(
  argv: string[],
  root = process.cwd(),
  signal = new AbortController().signal,
) {
  const [command, ...args] = argv;
  if (command === "record") return recordCommand(args, root);
  const { values } = parseArgs({
    args,
    options: {
      config: { type: "string" },
      local: { type: "boolean" },
      shift: { type: "string" },
      hours: { type: "string" },
      "max-batches": { type: "string" },
    },
  });
  if (command === "doctor" && values.config) {
    const { fatal, failed } = await doctor(readShift(resolve(root, values.config)), root, {
      signal,
    });
    return fatal || failed.size ? 2 : 0;
  }
  const id = shiftId(
    values.shift ?? (command === "start" ? new Date().toISOString().slice(0, 10) : ""),
  );
  const output = resolve(root, "runs", id),
    state = resolve(root, ".local", id);
  if (command === "second-opinion") {
    await secondOpinion(root, id, values.config);
    return 0;
  }
  if (command === "report") {
    const report = snapshot(output, state, id);
    await enrichReport(output, state, id, report.facts);
    if (values.config)
      await recoverOpenings(
        output,
        state,
        id,
        report.facts,
        readShift(resolve(root, values.config)),
      );
    writeMorning(output, report);
    return 0;
  }
  if (command !== "start" || !values.config)
    throw new Error("Expected start --config <file> or report --shift <id>");
  const local = values.local ?? false;
  const config = readShift(resolve(root, values.config));
  if (local) console.log(localBanner(config, root, state));
  const hours = number(values.hours, 7),
    limit = number(values["max-batches"], Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(limit)) throw new Error("Invalid batch limit");
  return withShiftTemp(root, id, async () => {
    const release = acquireLock(state);
    try {
      return await start({ id, state, output, config, local, hours, limit, signal });
    } finally {
      release();
    }
  });
}
if (import.meta.main) {
  const controller = new AbortController();
  process.on("SIGTERM", () => controller.abort());
  process.on("SIGINT", () => controller.abort());
  try {
    process.exitCode = await main(process.argv.slice(2), process.cwd(), controller.signal);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Shift failed");
    process.exitCode = error instanceof Misconfiguration ? 2 : 1;
  }
}
