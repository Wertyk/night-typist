import type { AttemptRecord, JournalEvent, StoredBatch } from "../src/index.ts";
import { makeCertificate, SHA } from "./fakes/index.ts";

export function entry(
  minutes: number,
  step: string,
  outcome: string,
  evidence: Record<string, string> = {},
): JournalEvent {
  return {
    type: "shift",
    batch: null,
    attempt: null,
    step,
    outcome,
    evidence,
    at: new Date(Date.UTC(2026, 1, 1, 17, 59 + minutes)).toISOString(),
  };
}
export function change(number: number, name = `fn_${number}`, seen = true) {
  const headSha = SHA(number);
  const file = `src/part_${number}.py`;
  const fn = { qualname: name, line: 3, complexity: 1, annotated: false };
  const certificate = {
    ...makeCertificate("certified", headSha),
    baseSha: SHA(0),
    file,
    anyCount: 1,
    functions: [
      { ...fn, annotated: true, witnessed: seen },
      { ...fn, qualname: "old", annotated: true, witnessed: false },
    ],
  };
  const attempt = {
    number: 1,
    baseSha: SHA(0),
    headSha,
    tokensUsed: 0,
    certificate,
    reason: null,
    gate: { headSha, status: "passed" as const, oldIssues: [], newIssues: [] },
  } satisfies AttemptRecord;
  const pullRequest = {
    number,
    url: `https://forge.example/pr/${number}`,
    baseSha: SHA(0),
    headSha,
    state: "merged" as const,
  };
  return {
    batchId: `part-${number}`,
    file,
    functions: [fn],
    attempts: [attempt],
    pullRequest,
    state: "merged",
    decision: null,
    note: null,
  } as const satisfies StoredBatch;
}
export function red(n: number, old: boolean, score = n): StoredBatch {
  const b = change(n);
  const issues = [
    {
      rule: "python:S3776",
      file: b.file,
      line: 3,
      message: old
        ? `Refactor this function to reduce its Cognitive Complexity from ${score} to the 15 allowed.`
        : "Replace this hint <script>",
    },
  ];
  const gate = {
    status: "failed" as const,
    headSha: b.pullRequest.headSha,
    newIssues: old ? [] : issues,
    oldIssues: old ? issues : [],
  };
  return {
    ...b,
    state: "parked",
    pullRequest: { ...b.pullRequest, state: "open" },
    attempts: [{ ...b.attempts[0], gate }],
  };
}
export function retry(b = change(12, "parse")): StoredBatch {
  const name = b.functions[0].qualname;
  const headSha = SHA(988 + b.pullRequest.number);
  const reasons = [
    {
      code: "hint_contradicted",
      function: name,
      line: 3,
      message: `${name} returned None; the hint was str.`,
    },
  ];
  const first = {
    ...b.attempts[0],
    gate: null,
    headSha,
    certificate: { ...b.attempts[0].certificate, verdict: "rejected" as const, headSha, reasons },
  };
  return { ...b, attempts: [first, { ...b.attempts[0], number: 2 }] };
}
export function night() {
  const reader: StoredBatch = {
    ...change(5),
    file: "reader.py",
    pullRequest: null,
    attempts: [],
    state: "parked",
    note: "reads_annotations",
  };
  const batches = [
    retry(),
    red(31, false),
    red(40, true),
    red(77, true),
    reader,
    change(6, "not_called", false),
  ];
  const sources = [
    { name: "example", project: "org:example", survey: { before: 3, total: 12 }, batches },
    { name: "broken", batches: [], error: "No access" },
  ];
  const events = [
    entry(0, "start_shift", "started"),
    ...[1, 3].map((minute) => ({
      ...entry(minute, minute === 1 ? "claim" : "merge", minute === 1 ? "claimed" : "merged", {
        target: "example",
      }),
      batch: "part-12",
    })),
    entry(5, "outage", "started", { step: "publish" }),
    entry(20, "outage", "ended", { step: "publish" }),
    { ...entry(22, "record", "parked", { target: "example" }), batch: "part-31" },
    entry(30, "start_shift", "resumed"),
    { ...entry(33, "park", "parked", { target: "example" }), batch: "part-40" },
    { ...entry(37, "record", "parked", { target: "example" }), batch: "part-77" },
    entry(40, "start_shift", "resumed"),
    { ...entry(43, "record", "merged", { target: "example" }), batch: "part-6" },
    entry(55, "end_shift", "complete"),
  ];
  const crashes = [entry(24, "crash", "137").at, entry(39, "crash", "137").at] as string[];
  return { sources, events, crashes };
}
function largeMerge(n: number): StoredBatch {
  const b = change(n, `parse_${n}`, (n - 1) % 3 !== 0);
  if (n % 100 === 0) return retry(b);
  if (n % 2 === 0) return b;
  const qualname = `lookup_${n}`;
  const behavior = [
    `Rule ${n} can fall through to None when the input ends with a comma.`,
    `Rule ${n} can fall through without a result for an empty expression.`,
    `Rule ${n} can fall through on unmatched quotes instead of raising an error.`,
  ];
  const reason = [
    behavior[n % 3],
    "The caller expects a string and passes the result directly to the formatter.",
    "A return hint that allows None fails that check, while a string alone is not accurate.",
    "The caller needs to handle the empty result or report an invalid expression.",
    "Either fix would change behavior and should be reviewed separately.",
  ]
    .slice(0, 1 + (n % 5))
    .join(" ");
  return {
    ...b,
    functions: [...b.functions, { ...b.functions[0], qualname, line: 9 }],
    attempts: [{ ...b.attempts[0], omissions: { [qualname]: reason } }],
  };
}
function waiting(n: number): StoredBatch {
  if (n <= 328) return red(n, n <= 320, n - 280);
  const b = change(n);
  const a = b.attempts[0];
  const open = {
    ...b,
    state: "parked" as const,
    pullRequest: { ...b.pullRequest, state: "open" as const },
  };
  if (n <= 334) return { ...open, attempts: [{ ...a, gate: { ...a.gate, status: "timeout" } }] };
  return { ...open, attempts: [], note: "Should this be part of the public interface?" };
}
export function largeNight() {
  const batches = [
    ...Array.from({ length: 300 }, (_, i) => largeMerge(i + 1)),
    ...Array.from({ length: 40 }, (_, i) => waiting(i + 301)),
  ];
  const events: JournalEvent[] = [entry(0, "start_shift", "started")];
  const crashes: string[] = [];
  let minute = 0;
  // Spread the waiting requests across the strip, without fabricating work during the gaps.
  const order = batches.slice(0, 300);
  for (const [i, batch] of batches.slice(300).entries()) order.splice(7 + i * 8, 0, batch);
  for (const b of order) {
    if (!b.pullRequest) throw new Error("Missing fixture pull request");
    if (minute === 90) {
      events.push(entry(minute, "outage", "started"));
      minute += 18;
      events.push(entry(minute, "outage", "ended"));
    }
    if (minute === 200) {
      const crash = entry(minute + 1, "crash", "137").at;
      if (crash) crashes.push(crash);
      minute += 9;
      events.push(entry(minute, "start_shift", "resumed"));
    }
    const evidence = {
      target: "parser",
      pullRequest: b.pullRequest.url,
      headSha: b.pullRequest.headSha,
    };
    const batch = b.batchId;
    if (b.attempts.length > 1)
      events.push({
        ...entry(++minute, "witness", "rejected", {
          ...evidence,
          headSha: b.attempts[0]?.headSha ?? "",
        }),
        batch,
        attempt: 1,
        type: "batch",
      });
    events.push({
      ...entry(++minute, "record", b.state, evidence),
      batch,
      attempt: b.attempts.length,
      type: "batch",
    });
  }
  events.push(entry(minute + 1, "end_shift", "complete"));
  return {
    sources: [
      { name: "parser", project: "org_parser", batches, survey: { before: 50, total: 550 } },
    ],
    events,
    crashes,
  };
}
