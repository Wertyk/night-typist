import {
  appendFileSync,
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { Journal, JournalEvent } from "@night-typist/application";

function sync(path: string) {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}
export function atomicWrite(path: string, data: string, beforeRename?: () => void) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, data, { flush: true, mode: 0o600 });
  beforeRename?.();
  renameSync(tmp, path);
  sync(dirname(path));
}
export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8"));
}
export function writeJson(path: string, data: unknown) {
  atomicWrite(path, JSON.stringify(data));
}

export function publicText(dir: string, text: string) {
  const repo = basename(dirname(dir)) === "runs" ? dirname(dirname(dir)) : process.cwd();
  const roots = [repo, process.cwd(), resolve(import.meta.dirname, "../../../..")].sort(
    (a, b) => b.length - a.length,
  );
  for (const path of roots) if (path.length > 1) text = text.replaceAll(path, "[repo]");
  const home = homedir();
  if (home.length > 1) text = text.replaceAll(home, "[home]");
  const token = process.env.GITHUB_TOKEN;
  return token ? text.replaceAll(token, "[redacted]") : text;
}
export function publicJson(dir: string, value: unknown) {
  return JSON.stringify(value, (_, v) => (typeof v === "string" ? publicText(dir, v) : v));
}
type Entry = JournalEvent & { at: string };
function line(e: Entry) {
  const attempt = e.attempt ? `attempt ${e.attempt}` : "";
  const detail = e.evidence.detail ?? e.evidence.reason ?? "";
  const target = e.evidence.target ? `[${e.evidence.target}] ` : "";
  const text = `${e.at.slice(11, 19)} ${target}${e.step.padEnd(10)} ${e.batch ?? "-"}  ${attempt}  ${e.outcome}  ${detail}`;
  return `${text.replaceAll(/[\r\n]/g, " ").trimEnd()}\n`;
}
export function readJournal(dir: string) {
  const path = join(dir, "events.jsonl");
  const bytes = existsSync(path) ? readFileSync(path) : Buffer.alloc(0);
  const end = bytes.lastIndexOf(10) + 1;
  const events: Entry[] = bytes
    .subarray(0, end)
    .toString()
    .split("\n")
    .filter(Boolean)
    .map((s) => JSON.parse(s));
  return { events, path, end, torn: bytes.length - end };
}
export function fileJournal(dir: string): Journal {
  mkdirSync(dir, { recursive: true });
  const log = join(dir, "night-shift.log");
  const { events, path, end, torn } = readJournal(dir);
  if (torn) truncateSync(path, end);
  // The human log can lag the durable append by a line after a kill.
  atomicWrite(log, publicText(dir, events.map(line).join("")));
  function append(event: JournalEvent) {
    const json = publicJson(dir, { ...event, at: new Date().toISOString() });
    const entry: Entry = JSON.parse(json);
    appendFileSync(path, `${json}\n`, { flush: true });
    events.push(entry);
    appendFileSync(log, line(entry), { flush: true });
  }
  if (torn)
    append({
      type: "shift",
      step: "resume",
      batch: null,
      attempt: null,
      outcome: "torn_tail",
      evidence: { bytes: String(torn) },
    });
  return {
    async append(e) {
      append(e);
    },
    async list() {
      return events.slice();
    },
  };
}
