import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { WitnessError, writeJson } from "@night-typist/adapters";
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
  type StoredBatch,
  witnessBatch,
} from "@night-typist/application";
import type { Decision } from "@night-typist/domain";
import { dispatch, type Offer, provider, review } from "./agents.ts";
import { type Crew, event } from "./crew.ts";
import { type Retry, typistBrief } from "./typist-brief.ts";

export type Active = {
  id: string;
  batchId: string;
  attempt: number;
  brief?: string;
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
async function offers(c: Crew): Promise<Offer[]> {
  const planned = (await c.store.list()).filter((b) => b.state === "planned").slice(0, 4);
  const dir = join(c.workbench.repo, c.config.tests);
  const tests = existsSync(dir) ? readdirSync(dir, { recursive: true, encoding: "utf8" }) : [];
  return Promise.all(
    planned.map(async ({ batchId, file, functions }) => {
      const lines = new Set(functions.map((f) => f.line));
      const issues = (await c.qualityGate.baselineIssues(file)).filter(
        (issue) => issue.line !== undefined && lines.has(issue.line),
      );
      const mod = basename(file, ".py");
      return {
        batchId,
        file,
        functions,
        issues,
        hasTests: tests.some(
          (name) => name.endsWith(`test_${mod}.py`) || name.endsWith(`${mod}_test.py`),
        ),
      };
    }),
  );
}
async function pick(c: Crew, a: Active) {
  if (!a.brief) {
    const options = await offers(c);
    const result = await dispatch(options, provider(c.local, options[0]?.batchId));
    c.inject("dispatch:during");
    a.batchId = result.batchId;
    a.brief = result.brief;
    save(c, a);
    await c.journal.append(
      event(await load(c, a.batchId), "dispatch", result.fallback ? "fallback" : "picked"),
    );
  }
  return "claim";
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
    const ms = pauseMs(run, value.retryAfterMs);
    await c.journal.append(
      event(value.batch, "pause", "unavailable", { detail: `waiting ${ms} ms` }),
    );
    await wait(c.local ? 1 : ms, undefined, { signal: c.signal });
    run = value.nextRun;
  }
}
async function certify(c: Crew, a: Active) {
  if (a.reason === "witness_error") return "park";
  try {
    const { certificate } = unwrap(await witnessBatch(c, a));
    writeJson(join(c.output, "certificates", `${certificate.headSha}.json`), certificate);
    return "judge";
  } catch (error) {
    if (!(error instanceof WitnessError)) throw error;
    a.reason = "witness_error";
    save(c, a);
    return "park";
  }
}
function route(c: Crew, a: Active, d: Decision) {
  if (d.kind === "retry") return "review";
  if (d.kind === "merge") return "merge";
  a.reason = d.reason;
  save(c, a);
  return "park";
}
async function feedback(c: Crew, a: Active) {
  const batch = await load(c, a.batchId);
  const attempt = batch.attempts.at(-1);
  if (a.reason) return "park";
  // A kill between saving feedback and checkpointing must not advance twice.
  if (!attempt || a.attempt > attempt.number) return "claim";
  if (batch.decision?.kind !== "retry") throw new Error("Review without reasons");
  const reasons = batch.decision.reasons;
  const diff = attempt.headSha ? await c.workbench.diff(attempt.baseSha, attempt.headSha) : "";
  const result = await review(reasons, diff, provider(c.local));
  c.inject("review:during");
  if ("question" in result) a.reason = result.question;
  else {
    a.retry = { reasons, diff, feedback: result.feedback };
    a.attempt++;
  }
  save(c, a);
  await c.journal.append(
    event(batch, "review", result.fallback ? "fallback" : a.reason ? "ask_human" : "send_back"),
  );
  return a.reason ? "park" : "claim";
}
export async function record(c: Crew, batch: StoredBatch) {
  if ((await c.journal.list()).some((e) => e.batch === batch.batchId && e.step === "record"))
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
    dispatch: () => pick(c, a),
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
    await_gate: async () =>
      unwrap(await awaitGate(c, a, c.config.gateTimeoutMs)).gate ? "judge_gate" : "record",
    judge_gate: async () => route(c, a, unwrap(await judgeBatch(c, a)).decision),
    merge: async () => {
      const result = unwrap(await mergeBatch(c, a));
      return result.batch.state === "published" ? route(c, a, result.decision) : "record";
    },
    review: () => feedback(c, a),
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
