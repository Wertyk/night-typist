import fs from "node:fs/promises";
import { basename, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { Journal } from "@night-typist/application";

const pauses = [100, 250, 500, 750, 1000];

// Cleanup must not replace either a successful result or the primary failure.
export async function housekeeping(name: string, action: () => Promise<void>, journal?: Journal) {
  for (let i = 0; ; i++) {
    try {
      await action();
      return true;
    } catch (error) {
      const pause = pauses[i];
      if (pause !== undefined) {
        await wait(pause);
        continue;
      }
      await reportDeferred(name, error, journal);
      return false;
    }
  }
}

async function reportDeferred(name: string, error: unknown, journal?: Journal) {
  const value = error instanceof Error && "code" in error ? error.code : undefined;
  const code = typeof value === "string" || typeof value === "number" ? value : "busy";
  const detail = `${basename(name)}: ${code}`;
  try {
    if (!journal) console.warn(`Cleanup deferred: ${detail}`);
    else
      await journal.append({
        type: "shift",
        step: "cleanup",
        outcome: "deferred",
        batch: null,
        attempt: null,
        evidence: { detail },
      });
  } catch {
    console.warn(`Cleanup deferred: ${detail}`);
  }
}

export function removeTemporary(path: string, journal?: Journal) {
  return housekeeping(path, () => fs.rm(path, { recursive: true, force: true }), journal);
}

/** Only the crew's private scratch names, while the shift lock is held. */
export async function sweepTemporary(dir: string, names: RegExp, journal?: Journal) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && names.test(entry.name))
      await removeTemporary(join(dir, entry.name), journal);
  }
}

const lockErrors = [
  /\.lock['`"]?: (?:file exists|resource temporarily unavailable)/i,
  /(?:acquire|obtain|waiting for|timed out waiting for) (?:a |the )?(?:file )?lock\b/i,
  /another git process seems to be running/i,
];

// Git and uv own their locks. Wait briefly for a competing writer; never
// unlink a lock, or treat a failed command as if it succeeded.
export async function whileLocked<T extends { code: number; stderr: string }>(
  run: () => Promise<T>,
  temporaryError?: RegExp,
) {
  let result = await run();
  for (const pause of pauses) {
    if (!result.code) break;
    if (
      !lockErrors.some((pattern) => pattern.test(result.stderr)) &&
      !temporaryError?.test(result.stderr)
    )
      break;
    await wait(pause);
    result = await run();
  }
  return result;
}
