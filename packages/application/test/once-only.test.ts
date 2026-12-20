import { describe, expect, it } from "vitest";
import { onceOnly } from "../src/index.ts";
import { FakeLedger } from "./fakes/index.ts";

function ops(calls: () => Promise<number>) {
  let acts = 0;
  let looks = 0;
  const act = async (): Promise<number> => {
    acts += 1;
    return calls();
  };
  const lookup = (kind: "happened" | "not_happened" | "unknown") => async () => {
    looks += 1;
    if (kind === "happened") return { kind, receipt: 7 } as const;
    if (kind === "not_happened") return { kind } as const;
    return { kind } as const;
  };
  return { act, lookup, stats: () => ({ acts, looks }) };
}

describe("onceOnly", () => {
  it("records the intent, acts once, and returns the receipt", async () => {
    const ledger = new FakeLedger();
    const { act, lookup, stats } = ops(() => Promise.resolve(42));
    const result = await onceOnly(ledger)("k", { lookup: lookup("not_happened"), act });
    expect(result).toEqual({ ok: true, value: { receipt: 42, repeated: false } });
    expect(stats()).toEqual({ acts: 1, looks: 1 });
    expect(ledger.entries.get("k")).toEqual({ key: "k", intent: true, receipt: 42 });
  });

  it("returns the stored receipt without acting when the ledger already has an outcome", async () => {
    const ledger = new FakeLedger();
    ledger.entries.set("k", { key: "k", intent: true, receipt: 42 });
    const { act, lookup, stats } = ops(() => Promise.resolve(99));
    const result = await onceOnly(ledger)("k", { lookup: lookup("not_happened"), act });
    expect(result).toEqual({ ok: true, value: { receipt: 42, repeated: true } });
    expect(stats()).toEqual({ acts: 0, looks: 0 });
  });

  it("recovers a crash before the action by acting on the next run", async () => {
    const ledger = new FakeLedger();
    ledger.entries.set("k", { key: "k", intent: true, receipt: null });
    const { act, lookup, stats } = ops(() => Promise.resolve(42));
    const result = await onceOnly(ledger)("k", { lookup: lookup("not_happened"), act });
    expect(result).toEqual({ ok: true, value: { receipt: 42, repeated: false } });
    expect(stats()).toEqual({ acts: 1, looks: 1 });
    expect(ledger.entries.get("k")?.receipt).toBe(42);
  });

  it("recovers a crash after the action by asking the outside world instead of acting again", async () => {
    const ledger = new FakeLedger();
    ledger.entries.set("k", { key: "k", intent: true, receipt: null });
    const { act, lookup, stats } = ops(() => Promise.resolve(99));
    const result = await onceOnly(ledger)("k", { lookup: lookup("happened"), act });
    expect(result).toEqual({ ok: true, value: { receipt: 7, repeated: true } });
    expect(stats()).toEqual({ acts: 0, looks: 1 });
    expect(ledger.entries.get("k")?.receipt).toBe(7);
  });

  it("recovers a crash after the receipt by returning it without any outside work", async () => {
    const ledger = new FakeLedger();
    ledger.entries.set("k", { key: "k", intent: true, receipt: 42 });
    const { act, lookup, stats } = ops(() => Promise.resolve(99));
    const result = await onceOnly(ledger)("k", { lookup: lookup("not_happened"), act });
    expect(result).toEqual({ ok: true, value: { receipt: 42, repeated: true } });
    expect(stats()).toEqual({ acts: 0, looks: 0 });
  });

  it("stops with an error instead of acting blindly when the outside world is unknown", async () => {
    const ledger = new FakeLedger();
    const { act, lookup, stats } = ops(() => Promise.resolve(42));
    const result = await onceOnly(ledger)("k", { lookup: lookup("unknown"), act });
    expect(result.ok).toBe(false);
    expect(stats()).toEqual({ acts: 0, looks: 1 });
    expect(ledger.entries.has("k")).toBe(false);
  });
});
