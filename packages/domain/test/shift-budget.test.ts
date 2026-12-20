import { describe, expect, it } from "vitest";
import { type ShiftBudget, shiftBudget } from "../src/index.ts";

const budget: ShiftBudget = { tokensUsed: 99, tokenBudget: 100, now: 999, endOfShift: 1000 };

describe("shiftBudget", () => {
  it("permits the next batch only while both resources remain", () => {
    expect(shiftBudget(budget)).toEqual({ canStart: true });
  });
  it.each([
    [{ tokensUsed: 100 }, "token_budget"],
    [{ tokensUsed: 101 }, "token_budget"],
    [{ now: 1000 }, "shift_end"],
    [{ now: 1001 }, "shift_end"],
    [{ now: 1000, tokensUsed: 100 }, "shift_end"],
  ] as const)("stops at the boundary %j", (change, reason) => {
    expect(shiftBudget({ ...budget, ...change })).toEqual({ canStart: false, reason });
  });
});
