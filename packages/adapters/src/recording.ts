import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import type { StoredBatch } from "@night-typist/application";
import { z } from "zod";
import { readShift, recordedTarget } from "./config.ts";
import { git, gitOutput } from "./git-workbench/index.ts";
import { removeTemporary } from "./housekeeping.ts";
import { readJournal, readJson } from "./journal/index.ts";

const sha = z.string().regex(/^[a-f0-9]{40}$/);
const text = z.string().trim().min(1);
const issue = z
  .object({ rule: text, file: text, message: text, line: z.number().int().optional() })
  .transform(({ line, ...fields }) => (line === undefined ? fields : { ...fields, line }));
const review = z.union([z.object({ feedback: text }), z.object({ question: text })]);
const attempt = z.object({
  patch: z.string(),
  pullRequest: z
    .string()
    .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/)
    .nullable(),
  review: review.nullable(),
  gate: z
    .object({
      status: z.enum(["passed", "failed", "timeout"]),
      oldIssues: z.array(issue),
      newIssues: z.array(issue),
    })
    .nullable(),
});
const batch = z.object({
  batchId: z.string().regex(/^[\w-]+-[a-f0-9]{8}$/),
  file: z
    .string()
    .regex(/^[\w./-]+\.py$/)
    .refine((p) => !p.startsWith("/") && !p.split("/").includes("..")),
  functions: z
    .array(
      z.object({
        qualname: text,
        annotated: z.boolean(),
        complexity: z.number(),
        line: z.number().int().positive(),
      }),
    )
    .nonempty(),
  outcome: z.enum(["merged", "parked"]),
  brief: text,
  briefSource: z.enum(["recorded", "selection"]),
  attempts: z.array(attempt).min(1).max(3),
});
const recording = z
  .object({
    version: z.literal(1),
    shift: text,
    snapshot: z.boolean(),
    target: recordedTarget,
    baseSha: sha,
    startedAt: z.iso.datetime(),
    endedAt: z.iso.datetime(),
    batches: z.array(batch).nonempty(),
  })
  .refine(
    (r) => new Set(r.batches.map((b) => b.batchId)).size === r.batches.length,
    "Duplicate batch",
  );
export type Recording = z.infer<typeof recording>;
// Consume each possible mail name once, even when no @ follows it.
const token = /\/(?:Users|home)\/[^\s/]+|[\w.+-]+(?:@[\w.-]+)?/g;
function redact(text: string) {
  return text.replaceAll(token, (part) =>
    part.startsWith("/") || part.includes("@") ? "[redacted]" : part,
  );
}
function validate(value: unknown) {
  const parsed = recording.parse(value);
  const json = JSON.stringify(parsed);
  if (redact(json) !== json) throw new Error("Personal data in recording; choose another patch");
  return parsed;
}
export function readRecording(file: string) {
  return validate(readJson(file));
}

type Options = {
  root: string;
  id: string;
  name: string;
  ids: string[];
  out: string;
  config: string | undefined;
};
function checkLock(file: string) {
  if (!existsSync(file)) return;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.prepare("SELECT * FROM owner").get();
  } catch {
    throw new Error("Shift is running");
  } finally {
    db.close();
  }
}
function source({ root, id, name, ids, config }: Options) {
  if (!/^[a-zA-Z0-9][\w.-]*$/.test(name)) throw new Error("Invalid target");
  const state = join(root, ".local", id),
    dir = join(state, name);
  checkLock(join(state, "shift.lock"));
  // The supplied detached archive has no shift runner, only a bare object store
  // and a journal cut at a completed record. Never relax the check for a shift.
  const snapshot =
    existsSync(join(dir, "repo.git")) &&
    existsSync(join(state, "events.jsonl")) &&
    !existsSync(join(state, "shift.lock")) &&
    !existsSync(join(state, "state.sqlite"));
  const { events, torn } = readJournal(snapshot ? state : join(root, "runs", id));
  const end = events.at(-1);
  if (torn || end?.step !== (snapshot ? "record" : "summary"))
    throw new Error("Expected a finished shift");
  const plan = events.find((e) => e.step === "plan_shift" && e.evidence.target === name);
  const shift = plan?.evidence.shiftId ?? id;
  const targets = readShift(resolve(root, config ?? `shifts/${shift}.json`)).targets;
  const target = recordedTarget.parse(targets.find((t) => t.name === name));
  const wanted = new Set(ids);
  if (wanted.size !== ids.length) throw new Error("Duplicate batch id");
  const ordered = events.filter(
    (e) => e.step === "record" && e.evidence.target === name && e.batch && wanted.delete(e.batch),
  );
  if (wanted.size) throw new Error(`Unknown or unfinished batch: ${[...wanted].join(", ")}`);
  const repo = join(dir, snapshot ? "repo.git" : "repo");
  return {
    dir,
    repo,
    ordered,
    meta: {
      version: 1,
      shift,
      snapshot,
      target,
      startedAt: plan?.at ?? events[0]?.at,
      endedAt: end.at,
    },
  };
}
function readState(dir: string, tmp: string) {
  const path = join(dir, "state.sqlite");
  // Immutable mode cannot consume WAL frames. Read those from a private copy,
  // so even SQLite's shared-memory bookkeeping never touches the night.
  if (existsSync(`${path}-wal`) && statSync(`${path}-wal`).size) {
    const copy = join(tmp, "copy.sqlite");
    for (const suffix of ["", "-wal"]) copyFileSync(path + suffix, copy + suffix);
    return new DatabaseSync(copy, { readOnly: true });
  }
  return new DatabaseSync(`${pathToFileURL(path).href}?immutable=1`, { readOnly: true });
}
function answer(db: DatabaseSync, key: string) {
  const row = db.prepare("SELECT data FROM meta WHERE key=?").get(key);
  if (!row) return null;
  return JSON.parse(String(row.data), (_, v) => (typeof v === "string" ? redact(v) : v));
}
async function capture(db: DatabaseSync, repo: string, batchId: string) {
  const row = db.prepare("SELECT data FROM batches WHERE id=?").get(batchId);
  if (!row) throw new Error(`Missing batch ${batchId}`);
  const b: StoredBatch = JSON.parse(String(row.data));
  const brief = answer(db, `dispatch:${batchId}`);
  const attempts = [];
  for (const a of b.attempts) {
    const patch = a.headSha
      ? await gitOutput(repo, "", [
          "diff",
          "--binary",
          "--no-ext-diff",
          sha.parse(a.baseSha),
          sha.parse(a.headSha),
          "--",
        ])
      : "";
    attempts.push({
      patch,
      gate: a.gate ?? null,
      review: answer(db, `review:${batchId}:${a.number}`),
      pullRequest: a.publication?.pullRequest.url ?? b.pullRequest?.url ?? null,
    });
  }
  return {
    base: b.attempts[0]?.baseSha,
    data: batch.parse({
      batchId,
      file: b.file,
      functions: b.functions,
      outcome: b.state,
      attempts,
      brief: brief ?? `Annotate ${b.functions.map((f) => f.qualname).join(", ")} in ${b.file}.`,
      briefSource: brief ? "recorded" : "selection",
    }),
  };
}

async function bundle(tmp: string, repo: string, data: Recording) {
  const { baseSha, target } = data;
  await git(tmp, "init", "-b", target.base);
  const objects = await git(repo, "rev-parse", "--path-format=absolute", "--git-path", "objects");
  writeFileSync(join(tmp, ".git/objects/info/alternates"), `${objects}\n`);
  const tree = await git(tmp, "rev-parse", `${baseSha}^{tree}`);
  const root = await git(
    tmp,
    "-c",
    "user.name=Night Typist",
    "-c",
    "user.email=",
    "commit-tree",
    tree,
    "-m",
    `Recorded base ${baseSha}`,
  );
  await git(tmp, "update-ref", "HEAD", root);
  await git(tmp, "bundle", "create", "base.bundle", "HEAD", `refs/heads/${target.base}`);
  let current = tree;
  for (const b of data.batches) {
    for (const a of b.attempts) {
      await git(tmp, "read-tree", current);
      if (!a.patch) continue;
      writeFileSync(join(tmp, "edit.patch"), a.patch);
      try {
        await git(tmp, "apply", "--cached", "edit.patch");
      } catch {
        throw new Error(`Patch for batch ${b.batchId} does not apply after the selected batches`);
      }
    }
    if (b.outcome === "merged") current = await git(tmp, "write-tree");
  }
}
export async function recordShift(options: Options) {
  const { out } = options;
  const { dir, repo, meta, ordered } = source(options);
  for (const area of [".local", "runs"]) {
    const sourceDir = resolve(options.root, area, options.id);
    if (out === sourceDir || out.startsWith(`${sourceDir}/`))
      throw new Error("Output inside source shift");
  }
  mkdirSync(dirname(out), { recursive: true });
  const tmp = mkdtempSync(join(dirname(out), ".record-"));
  try {
    const db = readState(dir, tmp);
    const rows = [];
    try {
      if (!meta.snapshot && answer(db, "active")) throw new Error("Unfinished shift: active batch");
      for (const event of ordered) rows.push(await capture(db, repo, String(event.batch)));
    } finally {
      db.close();
    }
    const data = validate({ ...meta, baseSha: rows[0]?.base, batches: rows.map((r) => r.data) });
    await bundle(tmp, repo, data);
    writeFileSync(join(tmp, "recording.json"), `${JSON.stringify(data, null, 2)}\n`);
    mkdirSync(out, { recursive: true });
    for (const file of ["base.bundle", "recording.json"])
      renameSync(join(tmp, file), join(out, file));
  } finally {
    await removeTemporary(tmp);
  }
}
