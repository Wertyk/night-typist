import { describe, expect, it } from "vitest";
import {
  morningFacts,
  planShift,
  renderMorning,
  reporterOffer,
  type StoredBatch,
  validateNote,
} from "../src/index.ts";
import { fakeCrew, SHA } from "./fakes/index.ts";
import { change, entry, largeNight, night } from "./morning-fixture.ts";

it("stores the opening survey atomically, including existing hints and files that read them", async () => {
  const file = {
    path: "a.py",
    contentHash: "h",
    readsAnnotations: false,
    functions: [
      { qualname: "f", line: 1, annotated: true, complexity: 2 },
      { qualname: "g", line: 2, annotated: false, complexity: 1 },
    ],
  };
  const crew = fakeCrew({
    sha: SHA(0),
    files: [file, { ...file, path: "b.py", readsAnnotations: true }],
  });
  await planShift(crew, { shiftId: "night", maxFunctions: 2 });
  expect((await crew.store.loadPlan("night"))?.survey).toEqual({ before: 2, total: 4 });
  expect((await crew.store.loadPlan("night"))?.baseSha).toBe(SHA(0));
  expect(crew.journal.events[0]?.evidence).toMatchObject({ before: "2", total: "4" });
});
it("ranks at most three distinct examples; gave up counts against us, not as different", () => {
  const base = { file: "lib.py", line: 12, place: "x", ours: "str", theirs: "bytes" };
  const places = [
    { ...base, qualname: "other", verdict: "different" as const },
    { ...base, qualname: "w", verdict: "wider" as const },
    {
      ...base,
      qualname: "FilePerms.from_path",
      theirs: "StrOrBytesPath",
      verdict: "narrower" as const,
    },
    { ...base, qualname: "key", verdict: "gave_up" as const, ours: "Any", theirs: "Hashable" },
    { ...base, qualname: "<script>", verdict: "open" as const },
  ];
  const opinion = {
    base: SHA(0),
    head: SHA(1),
    stubs: { package: "types-demo", version: "1" },
    totals: { same: 0, wider: 1, narrower: 1, different: 1, open: 1, missing: 0, gave_up: 1 },
    places,
  };
  const facts = morningFacts([{ name: "demo", batches: [change(1)], opinion }], [], "UTC");
  const { markdown, html, ledger } = renderMorning(facts);
  for (const page of [markdown, html]) {
    expect(page).toContain("The crew never saw them tonight");
    expect(page).toContain(
      "Both are definite in 3 places: 0 the same, 1 wider, 1 narrower, 1 different.",
    );
    expect(page).toContain("gave up on 1");
    expect(page).toContain("FilePerms.from_path");
    expect(page).toContain("Hashable");
    expect(page).not.toContain("`w`");
  }
  expect(ledger).toContain("second-opinion/demo.json");
  expect(ledger).toContain("&lt;script&gt;");
  expect(ledger).toContain("wider");
});
function mixed() {
  const n = night();
  return morningFacts(n.sources, n.events, "UTC", n.crashes);
}
it("groups decisions by cause, and explains a real rejection with the outcome and the matching evidence", () => {
  const facts = mixed();
  expect(facts.totals).toMatchObject({
    typed: 2,
    merged: 2,
    waiting: 4,
    decisions: 5,
    seen: 1,
    any: 2,
    rejected: 1,
    red: 3,
  });
  expect(facts.libraries[0]).toMatchObject({ before: 3, after: 5, left: 7 });
  expect(facts.groups[0]?.items.map((item) => item.pr?.number)).toEqual([40, 77]);
  expect(facts.catches).toHaveLength(2);
  expect(facts.groups[0]?.advice).toContain("too complex");
  expect(renderMorning(facts).markdown).toContain(
    "https://sonarcloud.io/dashboard?id=org%3Aexample&pullRequest=40",
  );
  const { markdown, html, ledger } = renderMorning(facts);
  for (const text of [markdown, html]) {
    for (const term of [
      "2 functions got type hints in 2 merged pull requests",
      "5 things need you",
      "17:59",
      "18:54",
      "UTC",
      "15 min",
      "2 crashes",
      "2 times",
      "No access",
      "reads annotations",
      "SonarQube",
      "#31",
      "#40",
      "#77",
      "Catch of the night",
      "parse returned None",
      "second try",
      "not_called",
      "ledger.md",
      "night-shift.log",
      `certificates/${SHA(1000)}.json`,
    ])
      expect(text).toContain(term);
    expect(text).not.toMatch(/<script|tokens|batch|checkpoint|attempts/i);
  }
  expect(ledger).toContain("https://sonarcloud.io/dashboard?id=org%3Aexample&pullRequest=31");
  expect(ledger).toContain("Replace this hint &lt;script&gt;");
  expect(ledger).toContain("reader.py");
  expect(facts.time).toMatchObject({
    longest: 24 * 60000,
    stops: 2,
    gaps: [expect.anything(), expect.anything()],
    outageMs: 900000,
  });
});
it("agrees with all 300 recorded merges, the ledger and both compact reports", () => {
  const n = largeNight();
  const facts = morningFacts(n.sources, n.events, "UTC", n.crashes);
  const rendered = renderMorning(facts);
  const all = rendered.ledger.split("\n").filter((line) => line.startsWith("| parser |"));
  const rows = all.filter((line) => line.includes("| Merged |"));
  expect(rows).toHaveLength(n.events.filter((e) => e.outcome === "merged").length);
  expect(all).toHaveLength(340);
  expect(n.events.filter((e) => e.outcome === "parked")).toHaveLength(40);
  expect(n.events.filter((e) => e.outcome === "rejected")).toHaveLength(3);
  expect(facts.groups).toHaveLength(4);
  expect(facts.time).toMatchObject({ outages: 1, stops: 1, crashes: [expect.any(Number)] });
  expect(facts.time.marks).toHaveLength(340);
  const reasons = n.sources.flatMap((s) =>
    s.batches.flatMap((b) => Object.values(b.attempts.at(-1)?.omissions ?? {})),
  );
  expect(reasons).toHaveLength(150);
  for (const reason of reasons) {
    expect(reason.length).toBeGreaterThanOrEqual(60);
    expect(reason.length).toBeLessThanOrEqual(400);
    expect(rendered.ledger).toContain(reason);
  }
  expect(Math.max(...reasons.map((r) => r.length))).toBeGreaterThan(350);
  const sum = (column: number) =>
    rows.reduce((total, row) => total + Number(row.split("|")[column]), 0);
  expect([sum(5), sum(6), sum(7)]).toEqual([300, 200, 300]);
  expect(facts.totals).toMatchObject({
    merged: rows.length,
    typed: sum(5),
    seen: sum(6),
    any: sum(7),
    waiting: 40,
    rejected: 3,
    omitted: 150,
  });
  expect(facts.libraries[0]).toMatchObject({ before: 50, after: 350, left: 200 });
  for (const page of [rendered.markdown, rendered.html]) {
    for (const word of [
      "300 functions",
      "300 merged pull requests",
      "200",
      "100",
      "parse_28",
      "ledger.md",
      "350",
    ])
      expect(page).toContain(word);
    expect(page).not.toMatch(/parse_31\b|<script|<img|<link |@import/);
    expect(page).toContain("3 versions rejected");
    expect(page).toContain("and 14 more");
    expect(page).toContain("Catch of the night");
    const left = page.split("Left alone on purpose")[1]?.split("How far to trust")[0] ?? "";
    expect(left).toContain("150 hints");
    expect(left).toContain("ledger.md");
    expect(left.match(/#\d+/g)).toHaveLength(3);
  }
  expect(rendered.html).toContain("prefers-color-scheme: dark");
  expect(rendered.html).toContain("size: A4");
  expect(rendered.markdown.split("\n").length).toBeLessThanOrEqual(80);
  expect(renderMorning(JSON.parse(JSON.stringify(facts)))).toEqual(rendered);
});
it("counts each newly occupied place including partial signatures, not the file or model claims", () => {
  const batches = [1, 2].map((n) => {
    const b = change(n),
      a = b.attempts[0],
      file = "same.py",
      key = `fn_${n}.x`;
    return {
      ...b,
      file,
      attempts: [
        {
          ...a,
          anyReasons: { [key]: "From a plugin <x>", unrelated: "ignore me" },
          certificate: {
            ...a.certificate,
            file,
            anyCount: 99,
            newPlaces: [key, `fn_${n}.return`],
            newAnyPlaces: n === 1 ? [key] : [key, `fn_${n}.return`],
          },
        },
      ],
    };
  });
  const facts = morningFacts([{ name: "lib", batches }], [], "UTC");
  const report = renderMorning(facts);
  expect(facts.totals.any).toBe(3);
  for (const page of [report.markdown, report.html]) {
    expect(page).toContain("3 of 4 new hints say");
    expect(page).toContain("which checks nothing; for 2 the crew says why.");
  }
  expect(report.ledger).toContain("Kept as Any on purpose: fn_1.x: From a plugin &lt;x&gt;");
  expect(report.ledger).toContain("fn_2.return");
  expect(report.ledger).not.toContain("ignore me");
});
it("does not sum whole-file Any on consecutive edits, count omitted hints or vouch for a different head", () => {
  const first = change(1),
    last = change(2),
    mismatch = change(3);
  const batches: StoredBatch[] = [
    {
      ...last,
      file: first.file,
      functions: [...last.functions, { ...first.functions[0], qualname: "left_out" }],
      attempts: [
        {
          ...last.attempts[0],
          certificate: { ...last.attempts[0].certificate, file: first.file, anyCount: 4 },
        },
      ],
    },
    first,
    { ...mismatch, pullRequest: { ...mismatch.pullRequest, headSha: SHA(99) } },
  ];
  const events = [first, last].map((b) => ({
    ...entry(b.pullRequest.number, "merge", "merged", {
      target: "a",
      headSha: b.pullRequest.headSha,
    }),
    batch: b.batchId,
  }));
  const f = morningFacts([{ name: "a", batches }], events, "UTC");
  expect(f.totals).toMatchObject({ merged: 3, typed: 2, proven: 2, any: 4 });
  expect(renderMorning(f).markdown).toContain("2 of 3");
  expect(renderMorning(f).ledger).toContain("left_out");
});
it("distinguishes no work from missing evidence, only reports silence over ten minutes", () => {
  const empty = morningFacts(
    [{ name: "idle", batches: [], survey: { before: 3, total: 3 } }],
    [entry(0, "start_shift", "started"), entry(10, "end_shift", "complete")],
    "UTC",
  );
  const { markdown } = renderMorning(empty);
  expect(empty.time.gaps).toHaveLength(0);
  expect(markdown).toContain("Nothing needed");
  expect(markdown).not.toMatch(
    /Catch of the night|Left alone on purpose|still running|proven for all/i,
  );
  expect(markdown).toContain("From the records");
  expect(renderMorning(morningFacts([], [], "UTC")).markdown).toContain("still running");
});
it("separates library resumes from real stops, keeps overlapping outage time and shows extended silence", () => {
  const events = [
    entry(0, "start_shift", "started"),
    entry(1, "resume", "resumed"),
    entry(2, "outage", "started", { step: "plan" }),
    entry(3, "outage", "started", { step: "clone" }),
    entry(4, "outage", "ended", { step: "plan" }),
    entry(5, "outage", "ended", { step: "clone" }),
    entry(6, "pause", "unavailable"),
    entry(18, "resume", "checkpoint_set_aside"),
    entry(30, "end_shift", "interrupted"),
    entry(42, "start_shift", "resumed"),
    entry(102, "end_shift", "complete"),
  ];
  const f = morningFacts(
    Array.from({ length: 9 }, (_, i) => ({ name: `lib${i}`, batches: [] })),
    events,
    "America/New_York",
  );
  expect(f.time).toMatchObject({
    outageMs: 180000,
    outages: 2,
    stops: 1,
    down: 720000,
    pauses: 1,
    pauseMs: 720000,
    longest: 3600000,
  });
  const page = renderMorning(f);
  for (const term of [
    "12:59",
    "1 h",
    "1 more",
    "unreadable saved step",
    "12 min recorded downtime",
  ])
    expect(page.markdown).toContain(term);
  expect(page.ledger).toContain("lib8");
});
it("credits hints discovered on the base but never presents them as our work", () => {
  const done = { ...change(1), attempts: [], pullRequest: null, state: "already_done" as const };
  const f = morningFacts(
    [{ name: "demo", survey: { before: 2, total: 5 }, batches: [done, change(2)] }],
    [],
    "UTC",
  );
  expect(f.libraries[0]).toMatchObject({ already: 1, typed: 1, before: 2, after: 4, left: 1 });
  expect(f.totals).toMatchObject({ merged: 1, typed: 1 });
});
it("escapes data and does not create links from malicious URLs or file names", () => {
  const b = change(1, "x`|<img src=x>\n## fake", false);
  const f = morningFacts(
    [
      {
        name: "<svg onload=bad>",
        project: "x&foo=evil",
        batches: [
          {
            ...b,
            file: "[bad](javascript:alert())",
            pullRequest: { ...b.pullRequest, url: "javascript:alert(1)" },
          },
        ],
      },
    ],
    [],
    "UTC",
  );
  const { html, ledger, markdown } = renderMorning(f);
  for (const s of [html, ledger, markdown])
    expect(s).not.toMatch(/<svg|<img|\]\(javascript:|href="javascript:|\n## fake/);
});
it("uses the journal for lost time, lists failed checks and limits the decision list", () => {
  const b = change(8),
    a = b.attempts[0];
  const base = { ...b, state: "parked" as const };
  const cases: StoredBatch[] = [
    { ...base, attempts: [{ ...a, gate: { ...a.gate, status: "timeout" } }] },
    {
      ...base,
      pullRequest: { ...b.pullRequest, number: 9, state: "closed" },
      note: "pull_request_closed",
    },
    {
      ...base,
      pullRequest: null,
      attempts: [{ ...a, certificate: null, gate: null, annotation: { kind: "rejected" } }],
    },
    {
      ...base,
      pullRequest: null,
      attempts: [{ ...a, gate: null, certificate: { ...a.certificate, verdict: "rejected" } }],
    },
    {
      ...base,
      pullRequest: null,
      attempts: [
        { ...a, gate: null, certificate: null, decision: { kind: "retry", reasons: ["no hints"] } },
      ],
    },
  ];
  const n = night();
  const event = (m: number, step: string, outcome: string) => ({
    ...entry(m, step, outcome, { target: "extra" }),
    batch: b.batchId,
    attempt: 1,
  });
  const events = [
    event(0, "claim", "claimed"),
    event(4, "witness", "rejected"),
    event(5, "judge", "retry"),
    event(6, "judge", "retry"),
    event(10, "outage", "started"),
    event(20, "outage", "started"),
    event(36, "end_shift", "complete"),
  ];
  const f = morningFacts([...n.sources, { name: "extra", batches: cases }], events, "UTC");
  expect(f.time).toMatchObject({ outages: 1, outageMs: 26 * 60000, reworkMs: 5 * 60000 });
  const page = renderMorning(f);
  expect(page.markdown).toContain("5 min on versions sent back");
  expect(page.markdown).toContain("Other decisions and options");
  expect(page.markdown).toContain("analysis timed out");
  expect(page.ledger).toContain("Reopen");
  expect(page.ledger).toContain("no hints");
});

it("counts legacy outcomes and omissions without treating a whole-file proof as a new hint", () => {
  const b = change(9, "parse", false);
  const info = {
    target: "archive",
    headSha: b.pullRequest.headSha,
    pullRequest: b.pullRequest.url,
    file: b.file,
  };
  const log = (batch: string, step: string, outcome: string, extra = {}) => ({
    ...entry(0, step, outcome, { ...info, ...extra }),
    batch,
  });
  const events = [
    log("ok", "typist", "annotated", { detail: "2 functions" }),
    log("ok", "record", "merged"),
    log("debt", "await_gate", "failed"),
    log("debt", "record", "parked", { reason: "old debt only", pullRequest: "pr/7" }),
    log("new", "await_gate", "failed", { newIssues: "1" }),
    log("new", "record", "parked", { pullRequest: "pr/8" }),
    log("reader", "record", "parked", { reason: "reads_annotations", pullRequest: "" }),
    log("other", "record", "parked", { pullRequest: "" }),
  ];
  const certificate = {
    ...b.attempts[0].certificate,
    functions: b.attempts[0].certificate.functions.slice(0, 1),
  };
  const archive = {
    certificates: new Map([[info.headSha, certificate]]),
    data: {
      numbers: { typed: 1, batches: 5, merged: 1, attempts: 3, tokensUsed: 0, parked: 4 },
      omitted: [{ text: "left out", evidence: { commit: info.headSha } }],
      endReason: null,
      merged: [],
      needsDecision: [],
      wentWrong: [],
      crashesAndResumes: [],
    },
  };
  const f = morningFacts([{ name: "archive", batches: [], archive }], events, "UTC");
  expect(f.totals).toMatchObject({ merged: 1, proven: 1, typed: 1, seen: 0, red: 2, waiting: 4 });
  expect(f.groups.map((g) => g.cause)).toEqual(["debt", "new", "reader", "review"]);
  expect(renderMorning(f).markdown).toContain("parse");
});
const good =
  "Look at #40. The old complexity issue affects `fn_40`. Decide whether to simplify first.";
describe("the Reporter can only choose from the offered facts", () => {
  const offer = reporterOffer(mixed());
  function check(note: string, pick: unknown = offer.catches[1]?.id) {
    const start = offer.starts.find((s) => s.text.includes("#40"))?.id;
    return validateNote(offer, { start, note, catch: pick });
  }
  it("allows offered names, counts, pull requests and another catch", () => {
    expect(check(good)).toBeNull();
    expect(check(good.replace("#40", "PR 40"))).toBeNull();
    expect(check(good.replace("old complexity issue", "complexity score of 40"))).toBeNull();
    expect(
      renderMorning(mixed(), {
        note: good,
        catch: offer.catches[1]?.id ?? "",
        author: "Reporter",
      }).markdown,
    ).toContain("Replace this hint");
  });
  it.each([
    "#2 is open",
    "PR 2 is open",
    "#12.1 is open",
    "#12x is open",
    "We did an excellent job",
    "//evil/thing",
    "#999 is open",
    "999 functions",
    "`not_seen`",
    "`parse",
    "<b>hi</b>",
    "[text](bad)",
    "HTTPS://bad.test",
    "www.bad.test",
    "We did great!",
    "bad@site.com",
    "1.7 cases",
    "word ".repeat(71),
  ])("rejects %s", (prefix) => {
    expect(check(`${prefix}. Look at \`fn_40\`. Still waiting.`)).toBeTruthy();
  });
  it("requires a short note and a valid catch id", () => {
    expect(check(good, "invented")).toBeTruthy();
    expect(check(" ", null)).toBeTruthy();
    expect(check("Read #40.")).toBeTruthy();
  });
});
