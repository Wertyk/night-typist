import { describe, expect, it } from "vitest";
import { type Certificate, type GateResult, judge, mayMerge, splitIssues } from "../src/index.ts";

const issue = { rule: "complexity", file: "thing.py", message: "Too many branches", line: 9 };
const old = { ...issue, line: 5 };
const fresh = { ...issue, rule: "types", message: "Fix this hint" };
const required = [
  "scope",
  "syntax",
  "same_program",
  "comments",
  "tests",
  "mypy",
  "runtime_evidence",
];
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
  checks: required.map((name) => ({ name, status: "passed" })),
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
  checks: certificate.checks.map((check) =>
    check.name === "tests" ? { ...check, status: "skipped" as const } : check,
  ),
} as const;

describe("splitIssues", () => {
  it("spends each matching baseline occurrence just once in PR order", () => {
    const second = { ...issue, line: 12 };
    const third = { ...issue, line: 17 };
    expect(splitIssues([issue, second], [old])).toEqual({
      oldIssues: [issue],
      newIssues: [second],
    });
    expect(splitIssues([issue, fresh, second, third], [old, old])).toEqual({
      oldIssues: [issue, second],
      newIssues: [fresh, third],
    });
  });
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

describe("Witness check names", () => {
  it.each(required)("both guards require exactly one passed %s", (name) => {
    const others = certificate.checks.filter((check) => check.name !== name);
    for (const checks of [
      others,
      [...others, { name: "unknown", status: "passed" } as const],
      [...certificate.checks, { name, status: "passed" } as const],
      [...others, { name, status: "failed" } as const],
    ]) {
      const invalid = { ...certificate, checks };
      expect(mayMerge(invalid, passed)).toBe(false);
      expect(judge(invalid, passed, 1).kind).toBe("human");
    }
  });
  it("requires exactly one passed imports check when the Witness reports a Python matrix", () => {
    const imports = { name: "imports", status: "passed" } as const;
    for (const matrix of [
      { importedVersions: ["3.14"] },
      { staticOnlyVersions: ["3.14"] },
      { importedVersions: [], staticOnlyVersions: [] },
    ]) {
      const current = { ...certificate, ...matrix };
      const complete = { ...current, checks: [imports, ...current.checks] };
      expect(mayMerge(complete, passed)).toBe(true);
      expect(judge(complete, passed, 1).kind).toBe("merge");
      for (const checks of [
        current.checks,
        [...complete.checks, imports],
        [...complete.checks, { ...imports, name: "unknown" }],
        [...current.checks, { ...imports, status: "failed" as const }],
        [...current.checks, { ...imports, status: "skipped" as const }],
      ]) {
        expect(mayMerge({ ...current, checks }, passed)).toBe(false);
        expect(judge({ ...current, checks }, passed, 1).kind).toBe("human");
      }
    }
  });
  it("does not depend on order", () => {
    expect(mayMerge({ ...certificate, checks: [...certificate.checks].reverse() }, passed)).toBe(
      true,
    );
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
