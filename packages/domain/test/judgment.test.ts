import { describe, expect, it } from "vitest";
import { type Certificate, type GateResult, judge, mayMerge, splitIssues } from "../src/index.ts";

const issue = { rule: "complexity", file: "thing.py", message: "Too many branches", line: 9 };
const old = { ...issue, line: 5 };
const fresh = { ...issue, rule: "types", message: "Fix this hint" };
const certificate: Certificate = {
  schemaVersion: 1,
  headSha: "a".repeat(40),
  baseSha: "b".repeat(40),
  file: issue.file,
  astSha256: "a".repeat(64),
  fileSha256: "b".repeat(64),
  minPython: "3.7",
  anyCount: 0,
  tools: {},
  verdict: "certified",
  reasons: [],
  functions: [{ qualname: "f", line: 4, annotated: true, witnessed: true }],
  checks: [{ name: "ast", status: "passed" }],
};
const rejected = {
  ...certificate,
  verdict: "rejected",
  reasons: [{ code: "logic_changed", message: "Undo logic change", line: 4, function: "f" }],
} as const;
const passed: GateResult = {
  status: "passed",
  headSha: certificate.headSha,
  newIssues: [],
  oldIssues: [issue],
};
const failed = { ...passed, status: "failed" } as const;
const skipped = {
  ...certificate,
  checks: [...certificate.checks, { name: "tests", status: "skipped" }],
} as const;

describe("splitIssues", () => {
  it("ignores line churn but requires the same rule, file and message", () => {
    const newIssues = [
      fresh,
      { ...issue, rule: "other" },
      { ...issue, file: "elsewhere.py" },
      { ...issue, message: "Changed" },
    ];
    expect(splitIssues([issue, ...newIssues], [old])).toEqual({ oldIssues: [issue], newIssues });
  });
});

describe("judge", () => {
  it.each([
    [certificate, passed, 1, "merge"],
    [certificate, { ...passed, oldIssues: [] }, 3, "merge"],
    [{ ...rejected, verdict: "needs_human" }, null, 1, "human"],
    [rejected, null, 1, "retry"],
    [rejected, null, 3, "human"],
    [certificate, failed, 1, "human"],
    [certificate, { ...failed, oldIssues: [] }, 2, "retry"],
    [certificate, { ...failed, oldIssues: [] }, 3, "human"],
    [certificate, { ...failed, newIssues: [fresh] }, 1, "retry"],
    [certificate, { ...failed, newIssues: [fresh] }, 3, "human"],
    [certificate, { ...passed, newIssues: [fresh] }, 2, "retry"],
    [certificate, { ...passed, newIssues: [fresh] }, 3, "human"],
    [certificate, { ...passed, status: "timeout", newIssues: [fresh] }, 1, "human"],
    [certificate, null, 1, "human"],
    [certificate, { ...passed, headSha: "other" }, 1, "human"],
    [skipped, passed, 2, "human"],
  ] as const)("decides for %j / %j on attempt %i: %s", (cert, gate, attempt, kind) => {
    expect(judge(cert, gate, attempt).kind).toBe(kind);
  });
  it("gives actionable feedback, excluding old debt", () => {
    expect(judge(rejected, null, 1)).toEqual({ kind: "retry", reasons: ["Undo logic change"] });
    expect(judge({ ...rejected, reasons: [] }, null, 1)).toMatchObject({
      kind: "retry",
      reasons: [expect.any(String)],
    });
    expect(judge(certificate, { ...passed, newIssues: [fresh] }, 1)).toEqual({
      kind: "retry",
      reasons: [expect.stringContaining(fresh.message)],
    });
    expect(judge(certificate, failed, 1)).toMatchObject({ reason: expect.stringMatching(/debt/) });
  });
});

describe("mayMerge", () => {
  it("permits clean same-commit evidence including old issues", () => {
    expect(mayMerge(certificate, passed)).toBe(true);
  });
  it.each([
    [rejected, passed],
    [{ ...certificate, verdict: "needs_human" }, passed],
    [{ ...certificate, headSha: "other" }, passed],
    [skipped, passed],
    [{ ...certificate, checks: [{ name: "tests", status: "failed" }] }, passed],
    [{ ...certificate, checks: [] }, passed],
    [certificate, failed],
    [certificate, { ...passed, status: "timeout" }],
    [certificate, { ...passed, newIssues: [fresh] }],
  ] as const)("refuses unsafe evidence: %j / %j", (cert, gate) => {
    expect(mayMerge(cert, gate)).toBe(false);
  });
});
