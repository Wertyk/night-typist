export type BatchState =
  | "already_done"
  | "planned"
  | "claimed"
  | "annotated"
  | "certified"
  | "rejected"
  | "published"
  | "merged"
  | "parked";

// A retry starts a new attempt on the same batch. Rejected work is never published.
const successors: Record<BatchState, readonly BatchState[]> = {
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

export function transition(from: BatchState, to: BatchState) {
  return successors[from].includes(to)
    ? ({ ok: true, value: to } as const)
    : ({ ok: false, error: { code: "illegal_transition", from, to } } as const);
}
