/** Both times are instants in milliseconds, supplied by the caller. */
export type ShiftBudget = {
  readonly tokensUsed: number;
  readonly tokenBudget: number;
  readonly now: number;
  readonly endOfShift: number;
};

export type ShiftDecision =
  | { readonly canStart: true }
  | { readonly canStart: false; readonly reason: "shift_end" | "token_budget" };

export function shiftBudget(budget: ShiftBudget): ShiftDecision {
  if (budget.now >= budget.endOfShift) return { canStart: false, reason: "shift_end" };
  if (budget.tokensUsed >= budget.tokenBudget) return { canStart: false, reason: "token_budget" };
  return { canStart: true };
}
