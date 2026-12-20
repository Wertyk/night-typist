import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  atomicWrite,
  publicJson,
  readJournal,
  readJson,
  readShiftState,
} from "@night-typist/adapters";
import {
  type Handover,
  type Journal,
  type JournalEvent,
  type LibrarySource,
  type MorningFacts,
  morningFacts,
  type ReportData,
  renderMorning,
  reporterOffer,
  type Shift,
} from "@night-typist/application";
import type { Certificate } from "@night-typist/domain";
import { type Store, shiftEvent } from "./crew.ts";
import { loadOpenings } from "./opening-survey.ts";
import { reporter, reporterKey } from "./reporter.ts";

type TargetInfo = { name: string; project?: string; error?: string; data?: ReportData };
type Snapshot = { facts: MorningFacts; note?: Handover };
function crashes(output: string) {
  const file = join(output, "crashes.log");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => {
      const match = /^(\S+) exit \d+$/.exec(line);
      return match?.[1] ? [match[1]] : [];
    });
}
// Rebuilding a report must use the same UTF-16 code unit order in every locale.
function codeUnitOrder(a: string, b: string) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
function stores(state: string) {
  if (!existsSync(state)) return [];
  return readdirSync(state, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(state, d.name, "state.sqlite")))
    .map((d) => d.name)
    .toSorted(codeUnitOrder);
}
function archive(output: string, events: JournalEvent[]) {
  const certificates = new Map<string, Certificate>();
  for (const event of events) {
    for (const head of [event.evidence.headSha, event.evidence.merge]) {
      if (!head || !/^[a-f0-9]{40,64}$/i.test(head) || certificates.has(head)) continue;
      const file = join(output, "certificates", `${head}.json`);
      if (existsSync(file)) certificates.set(head, readJson(file));
    }
  }
  return certificates;
}
function sources(
  output: string,
  state: string,
  id: string,
  events: JournalEvent[],
  targets: TargetInfo[],
): LibrarySource[] {
  const directories = stores(state);
  if (!targets.length) {
    const names = new Set([
      ...events.flatMap((e) => (e.evidence.target ? [e.evidence.target] : [])),
      ...directories,
    ]);
    targets = Array.from(names, (name) => ({ name }));
  }
  const missing = targets.some(
    (t) =>
      !directories.includes(t.name) &&
      events.some((e) => e.evidence.target === t.name && e.step === "record"),
  );
  const certificates = missing ? archive(output, events) : new Map<string, Certificate>();
  return targets.map(({ data, ...target }) => {
    if (!directories.includes(target.name)) {
      const history = { certificates, ...(data ? { data } : {}) };
      return { ...target, batches: [], archive: history };
    }
    return readShiftState(join(state, target.name), (get, batches) => ({
      ...target,
      batches: batches(),
      survey: get<Shift>(`plan:${id}`)?.survey,
    }));
  });
}
function pendingReport(state: string) {
  if (!existsSync(join(state, "state.sqlite"))) return null;
  return readShiftState(state, (get) => {
    const facts = get<MorningFacts>("finishing");
    if (!facts) return null;
    const note = get<Handover>(reporterKey(reporterOffer(facts)));
    return note ? { facts, note } : { facts };
  });
}
export function snapshot(output: string, state: string, id: string): Snapshot {
  const saved = readSnapshot(output, state, id);
  loadOpenings(output, saved.facts);
  return saved;
}
function readSnapshot(output: string, state: string, id: string): Snapshot {
  const { events } = readJournal(output);
  const summary = events.at(-1)?.step === "summary" ? events.at(-1)?.evidence.report : undefined;
  const saved: (Snapshot & { parts?: TargetInfo[] }) | null = summary ? JSON.parse(summary) : null;
  if (saved?.facts) return saved;
  const pending = pendingReport(state);
  if (pending) return JSON.parse(publicJson(output, pending));
  if (!existsSync(join(output, "events.jsonl")) && !stores(state).length)
    throw new Error("Unknown shift");
  const start = events.findLast((e) => e.step === "start_shift");
  const zone = start?.evidence.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const targets: TargetInfo[] = saved?.parts ?? JSON.parse(start?.evidence.targets ?? "[]");
  const end = events.findLast((e) => e.step === "end_shift" && !e.evidence.target);
  const errors: TargetInfo[] = JSON.parse(end?.evidence.errors ?? "[]");
  for (const t of targets) {
    const error = errors.find((e) => e.name === t.name)?.error;
    if (error) t.error = error;
  }
  const input = sources(output, state, id, events, targets);
  const facts = morningFacts(input, events, zone, crashes(output));
  const last = events.at(-1);
  const answer = last?.step === "reporter" ? last.evidence.answer : null;
  return JSON.parse(publicJson(output, answer ? { facts, note: JSON.parse(answer) } : { facts }));
}
export function writeMorning(output: string, { facts, note }: Snapshot) {
  mkdirSync(output, { recursive: true });
  const reports = renderMorning(facts, note);
  atomicWrite(join(output, "ledger.md"), reports.ledger);
  atomicWrite(join(output, "report.md"), reports.markdown);
  atomicWrite(join(output, "report.html"), reports.html);
  const { merged, typed, decisions } = facts.totals;
  console.log(
    `${typed} functions, ${merged} merged pull requests, ${decisions} decisions. ${facts.time.end ?? "Still running"}`,
  );
}
export async function finishMorning(
  output: string,
  facts: MorningFacts,
  common: Store,
  journal: Journal,
  local: boolean,
) {
  // Freeze the inputs before asking. On cold start finish this very report before
  // running another library, even when the previous process died in hand_over.
  common.put("finishing", facts);
  const note = await reporter(facts, common, journal, local);
  const report = publicJson(output, { facts, note });
  if ((await journal.list()).at(-1)?.evidence.report !== report)
    await journal.append(shiftEvent("summary", "reported", { report }));
  writeMorning(output, JSON.parse(report));
  common.put("finishing", null);
  if (facts.time.end === "misconfigured") return 2;
  return facts.time.end === "unexpected_errors" ? 1 : 0;
}
