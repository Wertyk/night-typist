import { expect, it } from "vitest";
import {
  morningFacts,
  renderMorning,
  reporterOffer,
  type StoredBatch,
  validateNote,
} from "../src/index.ts";
import { clip } from "../src/morning-format.ts";
import { highlights } from "../src/morning-highlights.ts";
import { SHA } from "./fakes/index.ts";
import { change, entry, largeNight, night, red } from "./morning-fixture.ts";

it("reports our cleanup failure once, not as a decision or a waiting pull request", () => {
  const b = change(8);
  const raw = "ENOTEMPTY, Directory not empty: scratch/tree";
  const parked: StoredBatch = {
    ...b,
    file: "sqlparse/sql.py",
    state: "parked",
    note: raw,
    pullRequest: { ...b.pullRequest, state: "open" },
    attempts: [],
  };
  const error = {
    ...entry(1, "unexpected", raw, { target: "sqlparse" }),
    type: "error",
    batch: b.batchId,
  };
  const events = [
    error,
    { ...entry(2, "record", "parked", { target: "sqlparse" }), batch: b.batchId },
  ];
  const facts = morningFacts([{ name: "sqlparse", batches: [parked] }], events, "UTC");
  expect(facts.totals).toMatchObject({ decisions: 0, waiting: 0 });
  expect(facts.time.marks).toHaveLength(0);
  expect(facts.libraries[0]?.waiting).toBe(0);
  const { markdown, html, ledger } = renderMorning(facts);
  expect(markdown).toContain(
    "We lost one finished change to our own housekeeping: a temporary folder could not be removed (`sqlparse/sql.py`). It can be tried again.",
  );
  for (const page of [markdown, html]) {
    expect(page).toContain("No decisions waiting.");
    expect(page.split("Needs you")[1]?.split("What went wrong")[0]).toContain(
      "Nothing needed from you.",
    );
    expect(page.split("What went wrong")[1]?.split("How far to trust")[0]).toMatch(
      /housekeeping.*sqlparse\/sql\.py.*tried again.*events\.jsonl/,
    );
    expect(page).not.toMatch(/ENOTEMPTY|scratch\/tree|by hand|No failures recorded/);
  }
  expect(JSON.stringify(reporterOffer(facts))).not.toMatch(/ENOTEMPTY|needs a decision/);
  expect(ledger).toContain(raw);
  expect(ledger).not.toMatch(/Needs review|In progress|need a decision\): 1/);
});

it("uses the unexpected step, not the wording or a different library's batch, even in a public log", () => {
  const raw = "write failure in private scratch space";
  const info = { target: "demo", file: "part.py", reason: raw };
  const b = change(7);
  const events = [
    { ...entry(1, "unexpected", raw, { target: "demo" }), type: "error", batch: b.batchId },
    { ...entry(2, "record", "parked", info), batch: b.batchId },
  ];
  const facts = morningFacts(
    [
      { name: "demo", batches: [], archive: { certificates: new Map() } },
      {
        name: "other",
        batches: [
          { ...b, state: "parked", attempts: [], pullRequest: null, note: "Check the interface." },
        ],
      },
    ],
    events,
    "UTC",
  );
  expect(facts.totals).toMatchObject({ decisions: 1, waiting: 1 });
  const { markdown, html, ledger } = renderMorning(facts);
  for (const page of [markdown, html]) {
    expect(page).toContain("1 thing needs you.");
    expect(page).toContain("Check the interface.");
    expect(page).toMatch(/What went wrong[\s\S]*on our side.*part\.py.*tried again.*events\.jsonl/);
    expect(page).not.toMatch(/private scratch|temporary folder/);
  }
  expect(ledger).toContain(raw);
  expect(ledger).toContain("Parked (need a decision): 1");
  expect(ledger).toContain("Parked (crew error): 1");
});

const restore =
  "Restore the removed or changed code; only edit annotations and their supporting imports or private TypeVars.";
function refused(n: number, code: string, message: string): StoredBatch {
  const b = change(n);
  const a = b.attempts[0];
  const reasons = [{ code, message, function: b.functions[0].qualname, line: 3 }];
  const verdict = code === "runtime_reader" ? "needs_human" : "rejected";
  const headSha = SHA(1000 + n);
  const first = {
    ...a,
    headSha,
    gate: null,
    certificate: { ...a.certificate, headSha, verdict, reasons },
  } as const;
  if (verdict === "needs_human")
    return { ...b, attempts: [first], state: "parked", pullRequest: null };
  return { ...b, attempts: [first, { ...a, number: 2 }] };
}

it("ranks a refused code change ahead of an earlier mypy error and tells each story once", () => {
  const batches = [
    refused(1, "mypy_error", "Widen the hint."),
    refused(2, "logic_changed", restore),
  ];
  const facts = morningFacts([{ name: "demo", batches }], [], "UTC");
  const offer = reporterOffer(facts);
  expect(facts.catches.map((c) => c.file)).toEqual(["src/part_2.py", "src/part_1.py"]);
  expect(offer.catches[0]?.text).toContain("changed code, not just hints");
  // The Reporter must not choose the mypy message over the refused code change either.
  expect(offer.catches.map((c) => c.id)).toEqual([facts.catches[0]?.id]);
  expect(JSON.stringify(offer)).not.toMatch(/Restore the|Widen the/);
  const { markdown, html, ledger } = renderMorning(facts);
  expect(markdown).toContain(
    "One version changed code, not just hints, in `src/part_2.py`. The Witness refused it; the second try was clean and was merged.",
  );
  for (const page of [markdown, html]) {
    expect(page.split("What went wrong")[1]?.split("Catch of the night")[0]).toMatch(
      /mypy.*part_1\.py/,
    );
    expect(page.split("Catch of the night")[1]).toMatch(
      /changed code.*part_2\.py.*second try.*certificates\//,
    );
    expect(page.split("Catch of the night")[1]).toContain(`certificates/${SHA(1002)}.json`);
    expect(page.match(/changed code, not just hints/g)).toHaveLength(1);
    expect(page).not.toMatch(/Restore the|Widen the/);
  }
  expect(ledger).toContain(restore);
  expect(ledger).toContain("Widen the hint.");
});

it.each([
  ["scope", "allowed"],
  ["syntax_error", "syntax"],
  ["comment_changed", "comment"],
  ["bare_annotation", "assignment"],
  ["name_collision", "name"],
  ["unavailable_import", "Python"],
  ["missing_future_import", "import time"],
  ["import_failed", "import"],
  ["tests_failed", "test"],
  ["runtime_reader", "at run time"],
  ["hint_contradicted", "test"],
  ["new_reason", "checks"],
])(
  "explains %s to the maintainer instead of quoting the Typist's instructions",
  (code, description) => {
    const instruction = "Fix this before the next submission.";
    const facts = morningFacts(
      [{ name: "demo", batches: [refused(3, code, instruction)] }],
      [],
      "UTC",
    );
    const { markdown, html, ledger } = renderMorning(facts);
    for (const page of [markdown, html]) {
      expect(page).not.toContain(instruction);
      expect(page).toContain(description);
      expect(page).toContain("src/part_3.py");
      if (code === "runtime_reader") expect(page).not.toMatch(/refused it|second try/);
    }
    expect(ledger).toContain(instruction);
  },
);

it("keeps the observed value, not the instruction, and does not invent a successful retry", () => {
  const b = refused(
    4,
    "hint_contradicted",
    "fn_4 returned None, but the hint says str. Correct the hint.",
  );
  const parked: StoredBatch = {
    ...b,
    state: "parked",
    pullRequest: null,
    attempts: b.attempts.slice(0, 1),
  };
  const facts = morningFacts([{ name: "demo", batches: [parked] }], [], "UTC");
  const { markdown, html, ledger } = renderMorning(facts);
  for (const page of [markdown, html]) {
    expect(page).toContain("fn_4 returned None, but the hint says str.");
    expect(page).not.toMatch(/Correct the hint|second try|was merged/);
    expect(page).toContain("Left for review");
  }
  expect(ledger).toContain("Correct the hint.");
});

const proof =
  "The merged version is proven to change nothing but hints; it runs exactly as before. Only whether the hint describes the values correctly is open.";

it("keeps a finished catch out of the starts, even when it took the most tries", () => {
  const fixed = refused(61, "logic_changed", restore);
  const inFlight = change(62);
  const batches: StoredBatch[] = [
    fixed,
    {
      ...inFlight,
      state: "parked",
      note: "pull_request_closed",
      pullRequest: { ...inFlight.pullRequest, state: "closed" },
    },
    change(63),
  ];
  const facts = morningFacts([{ name: "demo", batches }], [], "UTC");
  const offer = reporterOffer(facts);
  expect(offer.starts).toEqual([]);
  expect(offer.catches[0]?.text).toContain("#61");
  expect(offer.catches[0]?.text).toContain(proof);
  expect(
    validateNote(offer, {
      start: offer.catches[0]?.id,
      note: "Start with `src/part_61.py` (#61). The merged second try may behave differently. Check it.",
      catch: offer.catches[0]?.id,
    }),
  ).toBeTruthy();
});

it("isolates each human decision and each untested merged function, not just files or libraries", () => {
  const offer = reporterOffer(mixed());
  expect(offer.starts.map((s) => s.state).sort()).toEqual([
    "human",
    "merged",
    "waiting",
    "waiting",
    "waiting",
  ]);
  expect(new Set(offer.starts.map((s) => s.id)).size).toBe(5);
  const texts = offer.starts.map((s) => s.text).join(" ");
  expect(texts).not.toMatch(/#12|`parse`|No access|outage|crash/);
  expect(offer.starts.find((s) => s.state === "human")?.text).toMatch(
    /reader\.py.*reads annotations/,
  );
  const waiting = offer.starts.find((s) => s.text.includes("#40"));
  expect(waiting?.text).toMatch(/already|old issues/);
  const submission = {
    start: waiting?.id,
    catch: offer.catches[0]?.id,
    note: "Read #40. The old complexity issue stopped the merge. Decide whether to simplify first.",
  };
  expect(validateNote(offer, submission)).toBeNull();
  for (const other of [
    "`fn_77`",
    "fn_77",
    "`not_called`",
    "`reader.py`",
    "#77",
    "PR 77",
    "pull request 77",
    "#12",
    "`parse`",
    "77",
  ]) {
    const reason = validateNote(offer, {
      ...submission,
      note: `Read #40. Check ${other} too. Decide what to simplify.`,
    });
    expect(reason, other).toMatch(/#40.*(?:already|old issues)/);
    expect(reason).not.toContain("Check ");
  }
  for (const start of [undefined, "", "invented", offer.catches[0]?.id])
    expect(validateNote(offer, { ...submission, start })).toMatch(/start/i);
  expect(
    validateNote(offer, {
      ...submission,
      note: "Read #40. The change already merged. Check it again.",
    }),
  ).toMatch(/#40/);
});

it("does not turn a single inherited warning into several, or a parameter into a callable", () => {
  const offer = reporterOffer(oldIssues());
  const single = offer.starts.find((s) => s.pull === 20);
  expect(single?.text).toContain("one existing issue");
  const check = (note: string) => validateNote(offer, { start: single?.id, note });
  expect(
    check("Read #20. Old complexity issues stopped it. Decide whether to accept them."),
  ).toMatch(/one existing issue/);
  expect(check("Read #20. It has not merged. Decide whether to accept the old issue.")).toBeNull();
  expect(check("Read #20. The hint introduced a new issue. Fix that first.")).toMatch(
    /existing issue/,
  );
  const start = offer.starts.find((s) => s.pull === 32)?.id;
  expect(
    validateNote(offer, {
      start,
      note: "Check #32. Review callers of `group`. Decide whether to drop it.",
    }),
  ).toMatch(/parameter/);
  expect(
    validateNote(offer, {
      start,
      note: "Check #32. SonarQube flagged the unused parameter `group`. Review calls before removing it.",
    }),
  ).toBeNull();
});

it("refuses claims about merged behaviour and gives the certificate's actual scope on every retry", () => {
  const offer = reporterOffer(mixed());
  const merged = offer.starts.find((s) => s.state === "merged");
  expect(merged?.text).toContain(proof);
  const check = (claim: string) =>
    validateNote(offer, {
      start: merged?.id,
      catch: offer.catches[0]?.id,
      note: `Start with \`not_called\` (#6). ${claim}. Add a test.`,
    });
  for (const claim of [
    "It may behave differently",
    "It behaved well",
    "Its behavior changed",
    "Check its behaviour",
    "It breaks",
    "It broke",
    "It was broken",
    "It might be breaking calls",
    "Calls failed",
    "Check for failures",
    "It crashes",
    "It crashed",
    "It looks unsafe",
    "A regression is possible",
    "It regressed",
    "Look for bugs",
    "Fix the code",
    "That fixed the code",
    "The results differ",
    "The difference matters",
    "It changes the output",
    "It has no hint",
    "Merge it after review",
    "A token is missing",
    "It could change how the program runs",
    "A previous version was rejected",
    "Tests covered the new hint",
    "It hasn’t merged",
    "It is waiting for review",
  ])
    expect(check(claim), claim).toContain(proof);
  expect(check("No test called it")).toBeNull();
});

it("does not borrow a sibling's name even in the same merged pull request", () => {
  const first = change(14, "first", false);
  const second = change(15, "second", false);
  const a = first.attempts[0];
  const batch = {
    ...first,
    functions: [...first.functions, ...second.functions],
    attempts: [
      {
        ...a,
        certificate: {
          ...a.certificate,
          functions: [...a.certificate.functions, ...second.attempts[0].certificate.functions],
        },
      },
    ],
  };
  const offer = reporterOffer(morningFacts([{ name: "demo", batches: [batch] }], [], "UTC"));
  expect(offer.starts).toHaveLength(2);
  const start = offer.starts.find((s) => s.text.includes("`first`"))?.id;
  expect(
    validateNote(offer, {
      start,
      note: "Try `first` in #14. No test called it. Compare the result with its hint.",
    }),
  ).toBeNull();
  expect(
    validateNote(offer, {
      start,
      note: "Try `first` in #14. No test called `second`. Check its hint.",
    }),
  ).toContain(proof);
});

it("offers only explicit code prerequisites, even beyond the three reasons printed on the page", () => {
  const b = change(41);
  const omissions = {
    a: "The caller returns a string.",
    b: "The caller returns a list.",
    c: "The caller returns a number.",
    d: "Needs review.",
    e: "No code change is needed.",
    f: "Not sure.",
    g: "This does not require a code change.",
    possible: "It can be annotated without changing code.",
    h: "A code change is required first.",
    alias: "A correct hint needs a code change first.",
    other: "The hint is wrong until code changes.",
  };
  const batch = {
    ...b,
    functions: [
      ...b.functions,
      ...Object.keys(omissions).map((qualname) => ({ ...b.functions[0], qualname })),
    ],
    attempts: [{ ...b.attempts[0], omissions }],
  };
  const offer = reporterOffer(morningFacts([{ name: "demo", batches: [batch] }], [], "UTC"));
  expect(offer.starts).toHaveLength(3);
  expect(offer.starts.map((s) => s.subjects[0]).sort()).toEqual(["alias", "h", "other"]);
  expect(offer.starts.every((s) => s.state === "left out")).toBe(true);
  const start = offer.starts.find((s) => s.text.includes("`alias`"))?.id;
  expect(
    validateNote(offer, {
      start,
      note: "Check `alias`. Its hint was left out. Decide whether to change the code first.",
    }),
  ).toBeNull();
  expect(
    validateNote(offer, { start, note: "Check `alias`. Its hint was merged. Confirm its type." }),
  ).toMatch(/without a hint|left out/i);
});

it("does not present a guessed archive name as certified or as a place to start", () => {
  const facts = mixed();
  for (const lib of facts.libraries) for (const row of lib.rows) row.certificate = null;
  const offer = reporterOffer(facts);
  expect(offer.starts.some((s) => s.state === "merged")).toBe(false);
  expect(offer.catches[0]?.text).not.toContain(proof);
});

it("does not confuse other states with a merged hint that no test called", () => {
  const offer = reporterOffer(mixed());
  const human = offer.starts.find((s) => s.state === "human");
  const send = (note: string) =>
    validateNote(offer, { start: human?.id, note, catch: offer.catches[0]?.id });
  expect(
    send(
      "Review `reader.py`. It reads annotations at run time. Decide if adding hints is appropriate.",
    ),
  ).toBeNull();
  expect(send("Review `reader.py`. No test called it. Check its hint.")).toMatch(
    /reads annotations/,
  );
  expect(
    send("Review `reader.py`. SonarQube blocked the change. Simplify the code first."),
  ).toMatch(/reads annotations/);
  expect(send("Review the library. It reads annotations at run time. Decide what to do.")).toMatch(
    /reader\.py/,
  );
});

it("rejects borrowed sentences even with an offered name substituted", () => {
  const n = night();
  const offer = reporterOffer(morningFacts(n.sources, n.events, "UTC"));
  for (const sentence of [
    "The tests never went down that path.",
    "The hint can wait. The code reads its own annotations.",
  ])
    expect(
      validateNote(offer, {
        start: offer.starts.find((s) => s.state === "merged")?.id,
        note: `Start with \`not_called\`. ${sentence} Check the tests.`,
        catch: offer.catches[0]?.id,
      }),
    ).toMatch(/own words/i);
});
it("explains that a hint missing test coverage already merged, including the actual count", () => {
  const offer = reporterOffer(mixed());
  const merged = offer.starts.find((s) => s.state === "merged");
  expect(merged?.text).toMatch(/1 function.*merged.*`not_called`/);
  expect(
    validateNote(offer, {
      start: merged?.id,
      note: "I'd check `not_called`. Its hint went in without a call in the tests. Add one test that checks its return value.",
      catch: offer.catches[0]?.id,
    }),
  ).toBeNull();
});
it("does not blame the other functions in a change for the retries", () => {
  const n = night();
  const retry = n.sources[0]?.batches[0];
  const old = change(4, "already_ok");
  if (!retry) throw new Error("missing retry");
  const together = {
    ...retry,
    functions: [...retry.functions, ...old.functions],
    attempts: retry.attempts.map((a) => ({
      ...a,
      certificate: a.certificate
        ? {
            ...a.certificate,
            functions: [
              ...a.certificate.functions,
              { qualname: "already_ok", annotated: true, line: 10, witnessed: true },
            ],
          }
        : null,
    })),
  };
  const facts = morningFacts([{ name: "demo", batches: [together] }], [], "UTC");
  const tries = highlights(facts).find((h) => h.text.includes("tries"));
  expect(tries?.text).toContain("`parse`");
  expect(tries?.text).not.toContain("already_ok");
});
it("offers functions behind the busiest file so a colleague can explain what to inspect", () => {
  const offer = reporterOffer(oldIssues());
  expect(offer.starts.find((s) => s.text.includes("#20"))?.text).toContain("`fn_20`");
});
it("tells the Reporter which wording to change without echoing the rejected note", () => {
  const offer = reporterOffer(mixed());
  const problem = validateNote(offer, {
    start: offer.starts.find((s) => s.state === "merged")?.id,
    note: "Start with `not_called`. Check the token. Look for an unexpected result.",
    catch: offer.catches[0]?.id,
  });
  expect(problem).toMatch(/token.*value/i);
  expect(problem).not.toContain("unexpected result");
});
it("rejects numeric field dumps even when every number occurs in tonight's evidence", () => {
  const offer = reporterOffer(mixed());
  for (const sentence of [
    "There were two more decisions.",
    "The changes required 2 human decisions.",
    "We tried three hundred times.",
    "That took ninety tries.",
  ])
    expect(
      validateNote(offer, {
        start: offer.starts[0]?.id,
        note: `${sentence} Check the code. Then merge.`,
        catch: offer.catches[0]?.id,
      }),
    ).toBeTruthy();
});
it("names the function in a new issue, and keeps review and merge timestamps separate by target", () => {
  const b = red(31, false);
  const other = change(31);
  const event = (m: number, target: string, step: string, outcome: string) => ({
    ...entry(m, step, outcome, { target }),
    batch: b.batchId,
  });
  const f = morningFacts(
    [
      { name: "first", batches: [b] },
      { name: "second", batches: [other] },
    ],
    [
      event(0, "first", "claim", "claimed"),
      event(3, "first", "record", "parked"),
      event(4, "second", "claim", "claimed"),
      event(5, "second", "merge", "merged"),
      event(6, "second", "record", "merged"),
    ],
    "UTC",
  );
  const { markdown, html } = renderMorning(f);
  expect(markdown.split("## What went wrong")[1]?.split("## Catch")[0]).not.toContain(
    "Replace this hint",
  );
  expect(markdown.split("## Catch of the night")[1]).toMatch(/`fn_31`.*Replace this hint/);
  expect(html).toContain("first</text>");
  expect(html).toContain("second</text>");
  expect(f.time.marks.map((m) => m.elapsed)).toEqual([180000, 60000]);
});
it("does not report the chosen complexity finding again as the worst issue", () => {
  const b = red(54, true);
  const attempt = b.attempts[0];
  if (!attempt?.gate) throw new Error("Missing fixture gate");
  const batch = {
    ...b,
    attempts: [
      { ...attempt, gate: { ...attempt.gate, newIssues: attempt.gate.oldIssues, oldIssues: [] } },
    ],
  };
  const { markdown } = renderMorning(
    morningFacts([{ name: "parser", batches: [batch] }], [], "UTC"),
  );
  const wrong = markdown.split("## What went wrong")[1]?.split("## Catch")[0];
  expect(wrong).not.toContain("fn_54");
  expect(wrong).toContain("1 failed SonarQube check");
  expect(markdown.split("## Catch")[1]).toContain("fn_54");
});
it("shows archived pull requests with their analysis without exposing the old log vocabulary", () => {
  const info = {
    target: "demo",
    file: "worker.py",
    pullRequest: "https://forge.example/pr/8",
    reason: "Quality gate failed on old debt only",
  };
  const events = [
    { ...entry(1, "await_gate", "failed", info), batch: "worker" },
    { ...entry(2, "record", "parked", info), batch: "worker" },
  ];
  const f = morningFacts(
    [{ name: "demo", project: "org_demo", batches: [], archive: { certificates: new Map() } }],
    events,
    "UTC",
  );
  const page = renderMorning(f);
  expect(page.markdown).toContain("dashboard?id=org_demo&pullRequest=8");
  expect(page.markdown).not.toContain("Quality gate");
});
function mixed() {
  const n = night();
  return morningFacts(n.sources, n.events, "UTC", n.crashes);
}
function oldIssues() {
  const b = change(32, "Splitter.split");
  const a = b.attempts[0];
  const issues = [
    {
      rule: "python:S3776",
      file: b.file,
      line: 8,
      message:
        "Refactor this function to reduce its Cognitive Complexity from 42 to the 15 allowed.",
    },
    {
      rule: "python:S1172",
      file: b.file,
      line: 9,
      message: 'Remove the unused function parameter "group".',
    },
  ];
  const parked: StoredBatch = {
    ...b,
    state: "parked",
    pullRequest: { ...b.pullRequest, state: "open" },
    attempts: [
      {
        ...a,
        certificate: {
          ...a.certificate,
          functions: [
            {
              ...a.certificate.functions[0],
              qualname: "Splitter.split",
              line: 8,
              annotated: true,
              witnessed: true,
            },
          ],
        },
        gate: { ...a.gate, status: "failed", oldIssues: issues },
      },
    ],
  };
  return morningFacts(
    [{ name: "demo", project: "org_demo", batches: [red(20, true), parked] }],
    [],
    "UTC",
  );
}
it("leads with one decision for inherited issues, matching scores to certified lines, not the original lines or limit", () => {
  const f = oldIssues();
  expect(f.groups).toHaveLength(1);
  expect(f.totals.decisions).toBe(2);
  const { markdown, html, ledger } = renderMorning(f);
  const needs = markdown.split("## Needs you")[1]?.split("## What")[0] ?? "";
  expect(needs).toMatch(/too complex[\s\S]*Accept[\s\S]*`fn_20`.*complexity 20.*#20/);
  expect(needs).toMatch(/`Splitter.split`.*complexity 42.*#32/);
  expect(needs).toMatch(/\n\n[^\n]*#32[^\n]*also asks to remove the unused parameter `group`\./);
  expect(html).toMatch(
    /<p>For <a [^>]+>#32<\/a>[^<]*also asks to remove the unused parameter <code>group<\/code>\.<\/p>/,
  );
  expect(needs).not.toContain("— Remove");
  expect(ledger).toContain("Remove the unused function parameter &quot;group&quot;");
  expect(reporterOffer(f).starts.find((s) => s.text.includes("#32"))?.text).toContain("`group`");
  expect(needs.match(/dashboard\?id=org_demo&pullRequest=32/g)).toHaveLength(1);
  expect(html).toContain("<code>Splitter.split</code>");
  expect(ledger).toContain("Splitter.split");
});
it("offers sourced standouts as sentences, distinguishing a merge from a later record and measuring whole hours only", () => {
  const n = night();
  const log = (m: number, batch: string, step: string, outcome: string) => ({
    ...entry(m, step, outcome, { target: "example" }),
    batch,
  });
  const events = [
    ...n.events.slice(0, -1),
    log(61, "part-12", "record", "merged"),
    log(125, "part-6", "claim", "claimed"),
    entry(181, "end_shift", "complete"),
  ];
  const facts = morningFacts(n.sources, events, "UTC", n.crashes);
  const standouts = highlights(facts);
  const text = standouts.map((h) => h.text).join(" ");
  expect(text).toContain("`src/part_31.py`");
  expect(reporterOffer(facts).starts.find((s) => s.text.includes("#40"))?.text).toContain(
    "`src/part_40.py`",
  );
  expect(text).toMatch(/`fn_77`.*77/);
  expect(text).toMatch(/#12.*2 min/);
  expect(text).toMatch(/`parse`.*2 tries/);
  expect(text).toContain("19:00");
  expect(standouts).toHaveLength(5);
  const ledger = renderMorning(facts).ledger;
  for (const fact of standouts) {
    expect(fact.source).toBeTruthy();
    expect(ledger).toContain(fact.text);
  }
  expect(ledger).toContain("19:00");
  expect(reporterOffer(oldIssues()).starts.find((s) => s.text.includes("#32"))?.text).toContain(
    "`Splitter.split`",
  );
});
it("tells the chosen story once, distinguishes deliberate omissions and counts unexplained ones", () => {
  const b = change(8);
  const extra = {
    ...b,
    functions: [
      ...b.functions,
      ...["lost", "unexplained"].map((qualname) => ({ ...b.functions[0], qualname })),
    ],
    attempts: [{ ...b.attempts[0], omissions: { lost: "Needs a narrower type <bad>" } }],
  };
  const n = night();
  const pages = renderMorning(
    morningFacts([...n.sources, { name: "extras", batches: [extra] }], n.events, "UTC"),
  );
  for (const page of [pages.markdown, pages.html]) {
    const wrong = page.split("What went wrong")[1]?.split("Catch of the night")[0] ?? "";
    expect(wrong).toMatch(/fn_31.*Replace this hint[\s\S]*1 version rejected/);
    expect(wrong).toContain("1 without a reason given");
    expect(wrong).not.toMatch(/lost|unexplained|narrower/);
    expect(page.match(/parse returned None; the hint was str.*?second try/g)).toHaveLength(1);
    const left = page.split("Left alone on purpose")[1]?.split("How far to trust")[0] ?? "";
    expect(left).toMatch(/1 hint\b[\s\S]*lost.*#8.*Needs a narrower type &lt;bad&gt;/);
    expect(page).not.toContain("unexplained");
  }
  expect(pages.ledger).toContain("unexplained: No hint");
});
it("prefers concrete behavior to boilerplate, counts every omission but shows a reason once", () => {
  const b = change(9);
  const reasons = {
    a: "Needs review.",
    b: "Needs review.",
    c: "Not sure.",
    d: "Not in scope.",
    get_alias: "The method can fall through to an implicit `None`. It needs a code change first.",
    lookup: "The caller indexes the result but this method sometimes returns `None`.",
  };
  const extra = {
    ...b,
    functions: [
      ...b.functions,
      ...Object.keys(reasons).map((qualname) => ({ ...b.functions[0], qualname })),
    ],
    attempts: [{ ...b.attempts[0], omissions: reasons }],
  };
  const facts = morningFacts([{ name: "demo", batches: [extra] }], [], "UTC");
  const pages = renderMorning(facts);
  const offer = reporterOffer(facts)
    .starts.map((s) => s.text)
    .join(" ");
  expect(offer).toContain("`get_alias`");
  expect(offer).not.toContain("`lookup`");
  for (const page of [pages.markdown, pages.html]) {
    expect(page).toContain("No failures recorded");
    expect(page).toMatch(/Left alone on purpose[\s\S]*6 hints/);
    expect(page.match(/#9\b/g)).toHaveLength(3);
    expect(page.match(/Needs review\./g)).toHaveLength(1);
    expect(page).toContain("get_alias");
    expect(page).toContain("lookup");
  }
  for (const reason of Object.values(reasons)) expect(pages.ledger).toContain(reason.split("`")[0]);
});
it("shows the behavior behind a long explanation, not a trailing fragment, and keeps the original evidence", () => {
  const b = change(42);
  const reasons = {
    alias:
      "The method can fall through to an implicit `None`, which would require adding `return None` to the body.",
    match: `Return annotation omitted because the caller indexes the result with \`[1]\`; ${"extra detail ".repeat(18)}materialization.`,
    offset: `Return type: the result is a pair on success and a sentinel otherwise — but ${"the callers disagree and ".repeat(10)}so does mypy.`,
    previous: "Return type: same pair as above, and the same failures in the callers.",
    blank: "    ",
  };
  const extra = {
    ...b,
    functions: [
      ...b.functions,
      ...Object.keys(reasons).map((qualname) => ({ ...b.functions[0], qualname })),
    ],
    attempts: [{ ...b.attempts[0], omissions: reasons }],
  };
  const f = morningFacts([{ name: "demo", batches: [extra] }], [], "UTC");
  const { markdown, ledger } = renderMorning(f);
  expect(markdown).toContain("4 hints");
  expect(markdown).not.toContain("same pair as above");
  expect(ledger).toContain("same pair as above");
  expect(markdown).toContain("1 without a reason given");
  expect(markdown).toContain("fall off the end and return `None`");
  expect(markdown).toContain("The caller indexes the result with `[1]`.");
  expect(markdown).toContain("The result is a pair on success and a sentinel otherwise.");
  expect(markdown).not.toContain("extra detail");
  expect(ledger).toContain("materialization.");
  expect(ledger).toContain("so does mypy.");
  const offer = reporterOffer(f);
  expect(
    validateNote(offer, {
      start: offer.starts.find((s) => s.text.includes("`alias`"))?.id,
      note: "Start with `alias`. It can return `None`. Test that path before changing the code.",
    }),
  ).toBeNull();
});
it("limits functions across pull requests, not the number of requests", () => {
  const batch = change(7);
  const names = Array.from({ length: 20 }, (_, i) => `worker_${i + 1}`);
  const functions = names.map((qualname, i) => ({ ...batch.functions[0], qualname, line: i + 1 }));
  const many: StoredBatch = {
    ...batch,
    functions,
    attempts: [],
    state: "parked",
    pullRequest: { ...batch.pullRequest, state: "open" },
  };
  const pages = renderMorning(morningFacts([{ name: "demo", batches: [many] }], [], "UTC"));
  for (const page of [pages.markdown, pages.html]) {
    expect(page.match(/worker_\d+/g)).toEqual(names.slice(0, 6));
    expect(page).toContain("and 14 more");
    expect(page).toContain("ledger.md#decisions");
  }
  expect(pages.ledger).toContain("worker_20");
});
it("keeps complete sentences, or breaks the first at a whole word, never inside code", () => {
  expect(clip("The first. The next? A very long third sentence.", 25)).toBe("The first. The next?");
  expect(clip("The caller uses e.g. materialized results in the loop.", 28)).toBe(
    "The caller uses e.g. …",
  );
  expect(clip("It needs `a longer name` here.", 20)).toBe("It needs …");
  expect(clip("No materialization is necessary.", 10)).toBe("No …");
  expect(clip("indivisible", 6)).toBe("…");
  expect(clip("A short sentence.", 17)).toBe("A short sentence.");
});
it("marks the true event times, differentiates waiting work and breaks the strip for outages", () => {
  const { html, markdown, ledger } = renderMorning(mixed());
  expect(html).toMatch(/<header>[\s\S]*<svg[^>]*role="img"[\s\S]*<\/svg>[\s\S]*Needs you/);
  for (const [kind, n] of [
    ["merged", 2],
    ["waiting", 3],
    ["crash", 2],
    ["restart", 2],
    ["outage", 1],
  ] as const)
    expect(html.match(new RegExp(`class="${kind}"`, "g"))).toHaveLength(n);
  expect(html).toContain(">18:00</text>");
  expect(html).toContain('text-anchor="middle"');
  expect(html).toMatch(/class="merged"[^>]+stroke="#[a-f0-9]+"/);
  expect(html).toContain("example</text>");
  expect(markdown).toContain("Night at a glance");
  expect(ledger).toContain("18:02");
  expect(ledger).toContain("18:19");
  const n = largeNight();
  const { html: large } = renderMorning(morningFacts(n.sources, n.events, "UTC"));
  expect(large.match(/class="merged"/g)).toHaveLength(300);
});
it("renders offered names as code and escapes everything around them", () => {
  const f = mixed();
  const { markdown, html } = renderMorning(f, {
    author: "Reporter",
    note: "Start with `parse`. Read `src/part_40.py`. A & B.",
    catch: "",
  });
  expect(markdown).toContain("Start with `parse`. Read `src/part_40.py`. A &amp; B.");
  expect(markdown).toMatch(
    /Night at a glance.*\n\nStart with .*Written by the Reporter.*\n\n## Needs you/,
  );
  expect(html).toMatch(
    /<\/figure>\s*<p[^>]*>Start with .*<small>Written by the Reporter<\/small>.*[\s\S]*Needs you/,
  );
  for (const page of [markdown, html]) {
    expect(page).not.toContain("Handover");
    expect(page).toMatch(/Per library[\s\S]*night-shift.log/);
  }
  expect(renderMorning(f).markdown).not.toContain("choices above");
  expect(html).toContain(
    "Start with <code>parse</code>. Read <code>src/part_40.py</code>. A &amp; B.",
  );
});
it.each([
  "catch id",
  "offered",
  "omitted",
  "unseen",
  "red",
  "parked",
  "batches",
  "attempt",
  "gates",
  "tokens",
  "2 decisions",
  "decisions 2",
  "#12, #31 and #40",
  "2 and 2 and 2",
  "Counts: 2",
  "Read this; then that",
])("redirects logbook language: %s", (term) => {
  const offer = reporterOffer(mixed());
  expect(
    validateNote(offer, {
      start: offer.starts.find((s) => s.text.includes("#40"))?.id,
      note: `We have ${term}. Look at \`fn_40\`. Start there.`,
      catch: offer.catches[0]?.id,
    }),
  ).toMatch(/write|instead|describe|use|start|leave/i);
});
