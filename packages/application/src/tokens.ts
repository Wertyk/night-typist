export type TokenUsage = {
  readonly input: number;
  readonly cached: number;
  readonly output: number;
};

// Older receipts and providers may have a total but no breakdown.
export type TokenSpend = { readonly tokensUsed: number; readonly usage?: TokenUsage };

export function tokenSpend(usage: TokenUsage): TokenSpend {
  return { tokensUsed: Math.max(0, usage.input - usage.cached) + usage.output, usage };
}

export function addSpend(a: TokenSpend, b: TokenSpend): TokenSpend {
  const tokensUsed = a.tokensUsed + b.tokensUsed;
  if (!a.usage && !b.usage) return { tokensUsed };
  return {
    tokensUsed,
    usage: {
      input: (a.usage?.input ?? 0) + (b.usage?.input ?? 0),
      cached: (a.usage?.cached ?? 0) + (b.usage?.cached ?? 0),
      output: (a.usage?.output ?? 0) + (b.usage?.output ?? 0),
    },
  };
}
