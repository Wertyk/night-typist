import { describe, expect, it } from "vitest";
import { effectKey } from "../src/index.ts";

const BASE_SHA = "0123456789abcdef0123456789abcdef01234567";

describe("effectKey", () => {
  it("builds a key from the batch, the short base sha and the action", () => {
    expect(effectKey({ batchId: "batch-42", baseSha: BASE_SHA, action: "push" })).toEqual({
      ok: true,
      value: "nt/batch-42@0123456789ab/push",
    });
  });

  it("keeps the action in the key so each external action is idempotent on its own", () => {
    const keys = (["push", "open_pr", "merge"] as const).map((action) =>
      effectKey({ batchId: "batch-42", baseSha: BASE_SHA, action }),
    );

    expect(keys).toEqual([
      { ok: true, value: "nt/batch-42@0123456789ab/push" },
      { ok: true, value: "nt/batch-42@0123456789ab/open_pr" },
      { ok: true, value: "nt/batch-42@0123456789ab/merge" },
    ]);
  });

  it("rejects an empty batch id", () => {
    expect(effectKey({ batchId: "", baseSha: BASE_SHA, action: "push" })).toEqual({
      ok: false,
      error: { code: "empty_batch_id", message: "batch id must not be empty" },
    });
  });

  it.each(["batch 42", "batch\t42", "batch\n42", "batch@42"])(
    "rejects the batch id %j",
    (batchId) => {
      expect(effectKey({ batchId, baseSha: BASE_SHA, action: "push" })).toEqual({
        ok: false,
        error: {
          code: "invalid_batch_id",
          message: 'batch id must not contain whitespace or "@"',
        },
      });
    },
  );

  it.each([
    BASE_SHA.toUpperCase(),
    "0123456789abcdef0123456789abcdef0123456",
    "0123456789abcdef0123456789abcdef012345678",
    "0123456789abcdef0123456789abcdef0123456g",
    "",
  ])("rejects the base sha %j", (baseSha) => {
    expect(effectKey({ batchId: "batch-42", baseSha, action: "merge" })).toEqual({
      ok: false,
      error: {
        code: "invalid_base_sha",
        message: "base sha must be 40 lowercase hexadecimal characters",
      },
    });
  });
});
