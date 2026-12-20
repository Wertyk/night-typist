import type { EffectLedger } from "./ports.ts";
import type { Failure, Result } from "./result.ts";

export type LookupResult<T> =
  | { readonly kind: "happened"; readonly receipt: T }
  | { readonly kind: "not_happened" }
  | { readonly kind: "blocked"; readonly error: Failure }
  | { readonly kind: "unknown" };

export type OnceOnlyOptions<T> = {
  /** Ask the outside world whether the action already happened; unknown means "stop". */
  readonly lookup: (pending: boolean) => Promise<LookupResult<T>>;
  /** Perform the action and return its receipt. */
  readonly act: () => Promise<T>;
};

export type OnceOnlyResult<T> = Result<{ readonly receipt: T; readonly repeated: boolean }>;

/**
 * Every action outside goes through this helper so a killed-and-restarted shift never acts twice.
 *
 * 1. The ledger has an outcome -> return its receipt, do nothing.
 * 2. Otherwise ask the outside world first: if the action already happened there, record the
 *    outcome and return it. This covers a crash between the action and its receipt.
 * 3. Otherwise record the intent, act, record the outcome.
 *
 * If the outside world cannot be asked, stop with an error rather than acting blindly.
 */
export function onceOnly(ledger: EffectLedger) {
  return async function run<T>(
    key: string,
    options: OnceOnlyOptions<T>,
  ): Promise<OnceOnlyResult<T>> {
    const recorded = await ledger.lookup(key);
    if (recorded && recorded.receipt !== null) {
      return { ok: true, value: { receipt: recorded.receipt as T, repeated: true } };
    }

    const outside = await options.lookup(!!recorded?.intent);
    if (outside.kind === "blocked") return { ok: false, error: outside.error };
    if (outside.kind === "unknown") {
      return { ok: false, error: { code: "cannot_lookup", message: `Cannot check ${key}` } };
    }
    if (outside.kind === "happened") {
      await ledger.recordOutcome(key, outside.receipt);
      return { ok: true, value: { receipt: outside.receipt, repeated: true } };
    }

    if (!recorded?.intent) await ledger.recordIntent(key);
    const receipt = await options.act();
    await ledger.recordOutcome(key, receipt);
    return { ok: true, value: { receipt, repeated: false } };
  };
}
