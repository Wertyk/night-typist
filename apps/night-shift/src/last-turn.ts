import { randomUUID } from "node:crypto";
import { parkBatch, type StoredBatch } from "@night-typist/application";
import { type Active, load, unwrap } from "./actions.ts";
import { type Crew, event } from "./crew.ts";

export async function parkUnexpected(c: Crew, active: Active, batch: StoredBatch, reason: string) {
  // Preserve the accepted brief and review, not the failed Omega tool journal.
  if (!active.lastTurn) c.store.put(`retry:${batch.batchId}`, active);
  const ref = { batchId: batch.batchId, attempt: batch.attempts.length };
  return unwrap(await c.retry("park", () => parkBatch(c, ref, reason, !active.lastTurn))).batch;
}

// A pre-update park stored the receipts but not the state immediately before
// parking. Only an explicit unexpected -> park pair qualifies, never note text.
function priorState(batch: StoredBatch) {
  const attempt = batch.attempts.at(-1);
  if (!attempt) return "planned";
  if (attempt.publication) return "published";
  if (attempt.certificate)
    return attempt.certificate.verdict === "certified" ? "certified" : "rejected";
  if (attempt.annotation?.kind === "annotated") return "annotated";
  if (attempt.annotation?.kind === "rejected") return "rejected";
  return "claimed";
}

export async function recoverParks(c: Crew) {
  const log = await c.journal.list();
  for (const entry of log) {
    if (entry.type !== "error" || entry.step !== "unexpected" || !entry.batch) continue;
    const id = entry.batch;
    if (c.store.get(`retry:${id}`)) continue;
    const batch = await load(c, id);
    if (batch.state !== "parked" || entry.attempt !== (batch.attempts.length || null)) continue;
    const park = log.findLast((e) => e.batch === id && e.step === "park");
    if (park?.attempt !== entry.attempt || park.evidence.reason !== entry.outcome) continue;
    await c.store.save({ ...batch, retryFrom: priorState(batch) });
    const brief = c.store.get<string>(`dispatch:${id}`) ?? "Annotate only the listed functions.";
    c.store.put(`retry:${id}`, {
      batchId: id,
      attempt: entry.attempt ?? 1,
      ...(entry.attempt ? { brief } : {}),
    });
  }
}

export function lastTurn(c: Crew, batchId: string): Active {
  const saved = c.store.get<Omit<Active, "id">>(`retry:${batchId}`);
  if (!saved) throw new Error(`Missing retry context for ${batchId}`);
  return { ...saved, id: randomUUID(), lastTurn: true };
}

// The active pointer is durable first. A crash on either side of this save
// resumes the same turn; a second failure cannot put it back in the queue.
export async function resumeTurn(c: Crew, active: Active) {
  if (!active.lastTurn) return;
  const { retryFrom, ...batch } = await load(c, active.batchId);
  if (!retryFrom || batch.state !== "parked") return;
  const attempts = batch.attempts.slice();
  const last = attempts.pop();
  if (last) {
    const { parkReason, ...original } = last;
    attempts.push(original);
  }
  await c.store.save({ ...batch, state: retryFrom, note: null, attempts });
  await c.journal.append(event(batch, "retry", "unexpected_park"));
}
