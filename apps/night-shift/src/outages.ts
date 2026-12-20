import { setTimeout as wait } from "node:timers/promises";
import { Outage, outagePause } from "@night-typist/adapters";
import type { Journal } from "@night-typist/application";

export class ShiftEnded extends Error {}
export function retryOutages(
  journal: Journal,
  signal: AbortSignal,
  deadline: (step: string) => number,
  sleep = (ms: number) => wait(ms, undefined, { signal }),
  now = Date.now,
) {
  // A killed shift can already have an unmatched start in the durable journal.
  const pending = new Map<string, number>();
  const ready = journal.list().then((events) => {
    for (const e of events) {
      const step = e.evidence.step;
      if (e.step !== "outage" || !step) continue;
      if (e.outcome === "started") pending.set(step, Number(e.evidence.since));
      else pending.delete(step);
    }
  });
  async function notify(step: string, outcome: string, evidence: Record<string, string>) {
    await journal.append({
      type: "shift",
      step: "outage",
      outcome,
      batch: null,
      attempt: null,
      evidence: { step, ...evidence },
    });
  }
  async function recovered(step: string) {
    const since = pending.get(step);
    if (since === undefined) return;
    const durationMs = String(now() - since);
    await notify(step, "ended", { durationMs, detail: `${durationMs} ms` });
    pending.delete(step);
  }
  async function backOff(step: string, error: Outage, run: number) {
    if (!pending.has(step)) {
      const since = now();
      pending.set(step, since);
      await notify(step, "started", { detail: error.message, since: String(since) });
    }
    const remaining = deadline(step) - now();
    if (remaining > 0) await sleep(Math.min(remaining, outagePause(run, error)));
    if (now() >= deadline(step)) throw new ShiftEnded("shift_end");
  }
  return async function retry<T>(step: string, action: () => Promise<T>): Promise<T> {
    await ready;
    for (let run = 0; ; run++) {
      try {
        const result = await action();
        await recovered(step);
        return result;
      } catch (error) {
        if (!(error instanceof Outage)) throw error;
        await backOff(step, error, run);
      }
    }
  };
}
