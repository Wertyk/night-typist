import { describe, expect, it } from "vitest";
import { type BatchState, transition } from "../src/index.ts";

const edges: Record<BatchState, readonly BatchState[]> = {
  planned: ["claimed", "parked", "already_done"],
  already_done: [],
  claimed: ["annotated", "rejected", "parked"],
  annotated: ["certified", "rejected", "parked"],
  certified: ["published", "parked"],
  rejected: ["claimed", "parked"],
  published: ["merged", "claimed", "parked", "planned"],
  merged: [],
  parked: [],
};

describe("transition", () => {
  const states = Object.keys(edges) as BatchState[];
  it.each(states)("permits exactly the legal successors of %s", (from) => {
    for (const to of states) {
      expect(transition(from, to)).toEqual(
        edges[from].includes(to)
          ? { ok: true, value: to }
          : { ok: false, error: { code: "illegal_transition", from, to } },
      );
    }
  });
});
