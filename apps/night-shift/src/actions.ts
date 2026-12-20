import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { atomicWrite, Misconfiguration, publicJson, WitnessError } from "@night-typist/adapters";
import {
  annotateBatch,
  assessAnnotation,
  awaitGate,
  claimBatch,
  judgeBatch,
  mergeBatch,
  parkBatch,
  publishBatch,
  type Result,
  refreshPlan,
  type StoredBatch,
  witnessBatch,
} from "@night-typist/application";
import type { Decision } from "@night-typist/domain";
import { answers, type Offer, type Review } from "./agents.ts";
import { type Crew, event } from "./crew.ts";
import { ShiftEnded } from "./outages.ts";
import { type Retry, typistBrief } from "./typist-brief.ts";

export class BlindGate extends Misconfiguration {}

export type Active = {
  id: string;
  batchId: string;
  attempt: number;
  lastTurn?: boolean;
  brief?: string;
  offers?: Offer[];
  review?: {
    attempt: number;
    reasons: readonly string[];
    diff: string;
    fromWitness?: boolean;
    answer?: Review;
  };
  retry?: Retry;
  reason?: string;
};
export function unwrap<T>(result: Result<T>) {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}
export async function load(c: Crew, id: string) {
  const batch = await c.store.load(id);
  if (!batch) throw new Error(`Unknown batch ${id}`);
  return batch;
}
function save(c: Crew, a: Active) {
  c.store.put("active", a);
}
async function offers(
  c: Crew,
  planned: Omit<Offer, "issues" | "hasTests" | "failedBatches">[],
): Promise<Offer[]> {
  const tests = c.config.tests.flatMap((path) => {
    const dir = join(c.workbench.repo, path);
    if (!existsSync(dir)) return [];
    return statSync(dir).isFile()
      ? [path]
      : readdirSync(dir, { recursive: true, encoding: "utf8" });
  });
  const failures = (await c.store.list()).filter(
    (b) =>
      b.state === "parked" ||
      b.attempts.some(
        (attempt) =>
          attempt.decision?.kind === "retry" || attempt.certificate?.verdict === "rejected",
      ),
  );
  return Promise.all(
    planned.map(async ({ batchId, file, functions, readsAnnotations }) => {
      const lines = new Set(functions.map((f) => f.line));
      const issues = (await c.qualityGate.baselineIssues(file)).filter(
        (issue) => issue.file === file && issue.line !== undefined && lines.has(issue.line),
      );
      const mod = basename(file, ".py");
      return {
        batchId,
        file,
        functions,
        issues,
        readsAnnotations,
        failedBatches: failures
          .filter((b) => b.file === file && b.batchId !== batchId)
          .map((b) => b.batchId),
        hasTests: tests.some(
          (name) => name.endsWith(`test_${mod}.py`) || name.endsWith(`${mod}_test.py`),
        ),
      };
    }),
  );
}
async function facts(c: Crew, a: Active) {
  if (!a.brief) {
    if ((await load(c, a.batchId)).state !== "planned") return "record";
    const planned = unwrap(await refreshPlan(c, await c.workbench.refresh(), a.batchId));
    if (!planned.some((b) => b.batchId === a.batchId)) return "record";
    a.offers = await offers(c, planned);
    c.inject("facts:during");
    save(c, a);
  }
  return "dispatch";
}
export function pauseMs(run: number, suggested = 0) {
  return Math.min(900000, Math.max(suggested, 5000 * 2 ** (run - 1)));
}
async function annotate(c: Crew, a: Active) {
  const batch = await load(c, a.batchId);
  const brief = typistBrief(batch, c.config.minPython, a.brief ?? "", a.retry);
  const annotation = batch.attempts.at(-1)?.annotation;
  let run = annotation?.kind === "unavailable" ? annotation.nextRun - 1 : 1;
  for (;;) {
    const start = Date.now();
    const value = unwrap(await annotateBatch(c, { ...a, run }, brief));
    if (value.kind !== "unavailable") {
      const seconds = Math.round((Date.now() - start) / 1000);
      await c.journal.append(
        event(value.batch, "typist", value.kind, {
          detail: `${batch.functions.length} functions, ${seconds} s`,
        }),
      );
      return value.changed ? "certify" : "judge";
    }
    // A stored pause belongs to this attempt. On a cold start after cutoff
    // it must be able to advance to the next run rather than replay forever.
    const until = c.store.get<Active>("active")?.id === a.id ? c.recoveryEnd : c.end;
    const ms = Math.max(0, Math.min(until - Date.now(), pauseMs(run, value.retryAfterMs)));
    await c.journal.append(
      event(value.batch, "pause", "unavailable", { detail: `waiting ${ms} ms` }),
    );
    await wait(c.local ? 1 : ms, undefined, { signal: c.signal });
    if (Date.now() >= until) throw new ShiftEnded("shift_end");
    run = value.nextRun;
  }
}
async function certify(c: Crew, a: Active) {
  if (a.reason === "witness_error") return "park";
  try {
    const { certificate } = unwrap(await witnessBatch(c, a));
    atomicWrite(
      join(c.output, "certificates", `${certificate.headSha}.json`),
      publicJson(c.output, certificate),
    );
    return "judge";
  } catch (error) {
    if (!(error instanceof WitnessError)) throw error;
    a.reason = "witness_error";
    save(c, a);
    return "park";
  }
}
function route(c: Crew, a: Active, d: Decision) {
  if (d.kind === "retry") return "review_facts";
  if (d.kind === "merge") return "merge";
  a.reason = d.reason;
  save(c, a);
  return "park";
}
async function reviewFacts(c: Crew, a: Active) {
  const batch = await load(c, a.batchId);
  const attempt = batch.attempts.at(-1);
  if (!attempt) throw new Error("Review without reasons");
  if (a.review?.attempt === a.attempt) return "review";
  if (batch.decision?.kind !== "retry") throw new Error("Review without reasons");
  const reasons = batch.decision.reasons;
  const diff = attempt.headSha ? await c.workbench.diff(attempt.baseSha, attempt.headSha) : "";
  const fromWitness = attempt.certificate?.verdict === "rejected";
  a.review = { attempt: a.attempt, reasons, diff, fromWitness };
  c.inject("review_facts:during");
  save(c, a);
  return "review";
}
function feedback(c: Crew, a: Active) {
  if (a.reason) return "park";
  if (!a.review?.answer) throw new Error("No review answer");
  if (a.attempt > a.review.attempt) return "claim";
  const { answer: result, reasons, diff } = a.review;
  if ("question" in result) a.reason = result.question;
  else {
    a.retry = { reasons, diff, feedback: result.feedback };
    a.attempt++;
  }
  c.inject("feedback:during");
  save(c, a);
  return a.reason ? "park" : "claim";
}
export async function record(c: Crew, batch: StoredBatch) {
  const verification = batch.pullRequest?.verification;
  if (typeof verification === "object")
    atomicWrite(
      join(c.output, "certificates", `${verification.headSha}.json`),
      publicJson(c.output, verification),
    );
  if (
    (await c.journal.list()).some(
      (e) => e.batch === batch.batchId && e.step === "record" && e.outcome === batch.state,
    )
  )
    return;
  const head = batch.attempts.at(-1)?.headSha ?? "";
  await c.journal.append(
    event(batch, "record", batch.state, {
      file: batch.file,
      headSha: head,
      pullRequest: batch.pullRequest?.url ?? "",
      reason: batch.note ?? "",
    }),
  );
  c.inject("record:during");
}

export function actions(c: Crew, a: Active) {
  return {
    facts: () => facts(c, a),
    dispatch_fallback: async () => {
      await answers(c, a).pick(a.offers?.[0]?.batchId, "Annotate only the listed functions.", true);
      if (!a.brief) throw new Error("No offered batches");
      return "claim";
    },
    claim: async () => {
      unwrap(await claimBatch(c, a));
      return "annotate";
    },
    annotate: () => annotate(c, a),
    certify: () => certify(c, a),
    judge: async () => {
      const decision = unwrap(await assessAnnotation(c, a));
      c.inject("judge:during");
      return decision.kind === "publish" ? "publish" : route(c, a, decision);
    },
    publish: async () =>
      unwrap(await publishBatch(c, a)).batch.state === "published" ? "await_gate" : "record",
    await_gate: async () => {
      const { batch, gate } = unwrap(
        await awaitGate({ ...c, expired: () => Date.now() >= c.end }, a, c.config.gateTimeoutMs),
      );
      if (batch.pendingGate)
        throw new BlindGate(
          `SonarQube does not see pull requests of ${c.config.fork}. Give its GitHub App access to the repository.`,
        );
      return gate ? "judge_gate" : "record";
    },
    judge_gate: async () => route(c, a, unwrap(await judgeBatch(c, a)).decision),
    merge: async () => {
      const result = unwrap(await mergeBatch(c, a));
      return result.batch.state === "published" ? route(c, a, result.decision) : "record";
    },
    review_facts: () => reviewFacts(c, a),
    review_fallback: async () => {
      await answers(c, a).review({ feedback: a.review?.reasons.join("\n") ?? "" }, true);
      return "feedback";
    },
    feedback: () => Promise.resolve(feedback(c, a)),
    park: async () => {
      unwrap(await parkBatch(c, a, a.reason ?? "Human decision required"));
      return "record";
    },
    record: async () => {
      await record(c, await load(c, a.batchId));
      return "done";
    },
  };
}
