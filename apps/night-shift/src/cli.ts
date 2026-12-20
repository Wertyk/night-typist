import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { acquireLock, Misconfiguration, readJournal, readShift } from "@night-typist/adapters";
import { doctor } from "./doctor.ts";
import { report, start } from "./night.ts";

function number(value: string | undefined, defaultValue: number) {
  if (value === undefined) return defaultValue;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Expected a positive number");
  return n;
}
export async function main(
  argv: string[],
  root = process.cwd(),
  signal = new AbortController().signal,
) {
  const [command, ...args] = argv;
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
  const id = values.shift ?? (command === "start" ? new Date().toISOString().slice(0, 10) : "");
  if (!/^[a-zA-Z0-9][\w.-]*$/.test(id)) throw new Error("Invalid shift id");
  const output = resolve(root, "runs", id),
    state = resolve(root, ".local", id);
  if (command === "report") {
    if (!existsSync(join(output, "events.jsonl"))) throw new Error("Unknown shift");
    const { events } = readJournal(output);
    const summary = events.findLast((e) => e.step === "summary")?.evidence.report;
    if (!summary) throw new Error("Shift has no completed report");
    report(output, JSON.parse(summary));
    return 0;
  }
  if (command !== "start" || !values.config)
    throw new Error("Expected start --config <file> or report --shift <id>");
  const local = values.local ?? false;
  if (local) console.log("Local mode: answers are recorded. No network or keys.");
  const config = readShift(resolve(root, values.config));
  const hours = number(values.hours, 7),
    limit = number(values["max-batches"], Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(limit)) throw new Error("Invalid batch limit");
  const release = acquireLock(state);
  try {
    return await start({ id, state, output, config, local, hours, limit, signal });
  } finally {
    release();
  }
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
