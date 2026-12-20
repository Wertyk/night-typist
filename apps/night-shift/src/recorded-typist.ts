import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { executable } from "@night-typist/adapters/process";

export async function finishEdit(pid: string, parent: number) {
  const end = Date.now() + 2000;
  // ps may hide an orphan's argv. A private, per-tree handshake also works
  // in a stripped environment and cannot signal an unrelated reused PID.
  while (Date.now() < end || process.ppid !== parent) {
    if (existsSync(`${pid}.stop`)) {
      writeFileSync(`${pid}.stopped`, String(process.pid), { flush: true });
      return false;
    }
    if (Date.now() > end + 30000) return false;
    await wait(40);
  }
  return true;
}

// Standalone supervised child. Its own start receipt survives both the parent
// and the disposable tree, including a kill before the first byte is written.
export async function applyEdit([pid, log, tree]: string[], input: string) {
  if (!pid || !log || !tree) throw new Error("Missing Typist paths");
  const parent = process.ppid;
  writeFileSync(pid, String(process.pid), { flush: true });
  const { batchId, attempt, file, patch } = JSON.parse(input);
  writeFileSync(log, JSON.stringify({ batchId, attempt }), { flag: "wx", flush: true });
  if (!patch) return;
  execFileSync(executable("git"), ["apply", "--index", "-"], { cwd: tree, input: patch });
  const path = join(tree, file);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return;
  const typed = readFileSync(path);
  writeFileSync(path, typed.subarray(0, Math.floor(typed.length / 2)));
  if (await finishEdit(pid, parent)) writeFileSync(path, typed);
}
if (import.meta.main) await applyEdit(process.argv.slice(2), readFileSync(0, "utf8"));
