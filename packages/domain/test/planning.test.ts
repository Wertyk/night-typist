import { describe, expect, it } from "vitest";
import { planBatches, type SurveyFile } from "../src/index.ts";

const hash = (text: string) => {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value.toString(16).padStart(8, "0").repeat(8);
};
const file: SurveyFile = {
  path: "lib/my module.py",
  contentHash: hash("original"),
  readsAnnotations: false,
  functions: ["start", "A.x", "typed", "A.y", "A.z", "B.x", "B.y", "end"]
    .map((qualname, line) => ({
      qualname,
      line: line + 1,
      annotated: qualname === "typed",
      complexity: 5,
    }))
    .reverse(),
};
const survey = { sha: "a".repeat(40), files: [file] };
const options = { maxFunctions: 3, hash };

describe("planBatches", () => {
  it("orders by source line and moves a class to a fresh batch rather than splitting it", () => {
    const result = planBatches(survey, options);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.batches.map((batch) => batch.functions.map((fn) => fn.qualname))).toEqual([
      ["start"],
      ["A.x", "A.y", "A.z"],
      ["B.x", "B.y", "end"],
    ]);
    expect(file.functions[0]?.qualname).toBe("end");
    expect(result.value.batches[0]).toMatchObject({
      batchId: expect.stringMatching(/^my-module-[0-9a-f]{8}$/),
      file: file.path,
    });
  });

  it("splits oversized classes and never mixes files or includes annotated functions", () => {
    const second = { ...file, path: "other.py", functions: file.functions.slice(-1) };
    const typed = { ...file, functions: file.functions.filter((fn) => fn.annotated) };
    const result = planBatches(
      { ...survey, files: [file, typed, second] },
      { ...options, maxFunctions: 2 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.batches.flatMap((batch) => batch.functions.map((fn) => fn.qualname)),
    ).toEqual(["start", "A.x", "A.y", "A.z", "B.x", "B.y", "end", "start"]);
    expect(result.value.batches.every((b) => b.functions.length <= 2)).toBe(true);
    expect(result.value.batches.at(-1)).toMatchObject({
      file: "other.py",
      functions: second.functions,
    });
  });

  it("parks runtime readers separately with a reason", () => {
    expect(
      planBatches({ ...survey, files: [{ ...file, readsAnnotations: true }] }, options),
    ).toEqual({
      ok: true,
      value: { batches: [], parked: [{ file: file.path, reason: "reads_annotations" }] },
    });
  });

  it("keys by path, content and names, not line numbers, commit or ordering of the input", () => {
    function id(input: SurveyFile, sha = survey.sha) {
      const result = planBatches({ sha, files: [input] }, options);
      if (!result.ok) throw new Error(result.error);
      return result.value.batches[0]?.batchId;
    }
    expect(id(file)).toEqual(
      id(
        { ...file, functions: file.functions.map((f) => ({ ...f, line: f.line + 4 })).reverse() },
        "b".repeat(40),
      ),
    );
    expect(id(file)).not.toEqual(id({ ...file, path: `new/${file.path}` }));
    expect(id(file)).not.toEqual(id({ ...file, contentHash: hash("other") }));
    expect(id(file)).not.toEqual(id({ ...file, functions: file.functions.slice(0, -1) }));
    expect(id({ ...file, path: "☃.py" })).toMatch(/^module-/);
    expect(id({ ...file, path: "my_module + util.py" })).toMatch(/^my_module-util-/);
  });

  it.each([0, -1, 1.5, 6, Number.NaN, Infinity])("rejects unsafe limits: %s", (maxFunctions) => {
    expect(planBatches(survey, { ...options, maxFunctions })).toEqual({
      ok: false,
      error: "invalid_max_functions",
    });
  });

  it("rejects unusable hashes and colliding ids rather than losing batches", () => {
    expect(planBatches(survey, { ...options, hash: () => "?" })).toEqual({
      ok: false,
      error: "invalid_hash",
    });
    expect(planBatches(survey, { ...options, hash: () => "0".repeat(64) })).toEqual({
      ok: false,
      error: "duplicate_batch_id",
    });
  });
});
