import type { Recording } from "@night-typist/adapters";

type Batches = Recording["batches"];
export type Point = { batchId: string; attempt: number; step: string; interrupted?: boolean };
export const key = ({ batchId, attempt }: Pick<Point, "batchId" | "attempt">) =>
  `${batchId}#${attempt}`;
export function resumeText(current: Point | null, finished: Point[]) {
  const batches = finished.filter((p) => p.step === "record").map((p) => p.batchId);
  const steps = finished
    .filter((p) => p.batchId === current?.batchId)
    .map((p) => `${p.step} (${p.attempt})`);
  const where = current
    ? `${current.step} (${current.batchId}, attempt ${current.attempt})`
    : "between steps";
  return [
    `Plug pulled ${where}. Resuming from the last checkpoint.`,
    `Finished batches that will not run again: ${batches.join(", ") || "none"}.`,
    `Finished steps (attempt) that will not run again: ${steps.join(", ") || "none"}.`,
  ].join("\n");
}

export type Counts = { runs: string[]; pushes: string[]; opens: string[]; merges: string[] };
export function expected(batches: Batches) {
  const plan: Counts = { runs: [], pushes: [], opens: [], merges: [] };
  for (const { batchId, attempts, outcome } of batches) {
    attempts.forEach(({ gate }, i) => {
      const id = key({ batchId, attempt: i + 1 });
      plan.runs.push(id);
      if (gate) plan.pushes.push(id);
    });
    if (attempts.some((a) => a.gate)) plan.opens.push(batchId);
    if (outcome === "merged") plan.merges.push(batchId);
  }
  return plan;
}
function subtract(a: string[], b: string[]) {
  const remaining = a.slice();
  for (const value of b) {
    const i = remaining.indexOf(value);
    if (i !== -1) remaining.splice(i, 1);
  }
  return remaining;
}
const rows = [
  ["runs", "Typist runs"],
  ["pushes", "Pushes"],
  ["opens", "Pull requests"],
  ["merges", "Merges"],
] as const;
export function audit(plan: Counts, actual: Counts, cuts: Point[]) {
  const where = cuts.map((p) => `${p.step} (${p.batchId})`).join(", ");
  const lines = [
    `Plug pulled ${cuts.length} times: ${where || "none"}`,
    "",
    "                  expected   happened   repeated",
  ];
  const allowed = cuts.filter((p) => p.step === "annotate" && p.interrupted).map(key);
  const errors = [];
  for (const [field, title] of rows) {
    const wanted = plan[field],
      found = actual[field];
    const missing = subtract(wanted, found),
      extra = subtract(found, wanted);
    const wrong = field === "runs" ? subtract(extra, allowed) : extra;
    const honest = subtract(extra, wrong);
    const comment = honest.length
      ? `   ${honest.length} killed half-way: ${honest.join(", ")}`
      : "";
    const numbers = [wanted.length, found.length, wrong.length]
      .map((n) => String(n).padStart(11))
      .join("");
    lines.push(`${title.padEnd(15)}${numbers}${comment}`);
    if (missing.length) errors.push(`${title} missing: ${missing.join(", ")}`);
    if (wrong.length) errors.push(`${title} unexpected: ${wrong.join(", ")}`);
  }
  return { ok: errors.length === 0, text: [...lines, ...errors].join("\n") };
}

// Draw step windows, not wall-clock seconds: the same seed works on a slower
// laptop too. Spare cuts repeat the first interrupted edit before it commits.
export function schedule(batches: Batches, n: number, seed: number) {
  const windows: Point[] = [];
  for (const { batchId, attempts, outcome } of batches) {
    attempts.forEach(({ patch, gate }, i) => {
      const at = (step: string) => windows.push({ batchId, attempt: i + 1, step });
      if (patch) {
        at("annotate");
        at("certify");
      }
      if (gate) at("publish");
      if (outcome === "merged" && i === attempts.length - 1) at("merge");
    });
  }
  if (!windows.length) throw new Error("No recorded edits to interrupt");
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  while (windows.length > n) windows.splice(Math.floor(random() * windows.length), 1);
  const first = windows[0];
  if (first) while (windows.length < n) windows.unshift(first);
  return windows.map((p) => ({
    ...p,
    delay: (p.step === "annotate" ? 600 : 100) + Math.floor(random() * 350),
  }));
}
