import type { Row } from "./morning-rows.ts";
import type { JournalEvent } from "./ports.ts";

type Stamp = { at: number; event: JournalEvent };
type Interval = { from: number; to: number };

// A resume per library (and a second look at a blind gate) is not a restart.
function stretches(stamps: Stamp[], crashes: number[], first: number, last: number) {
  const starts = stamps.filter(({ event: e }) => e.step === "start_shift");
  const resumes = starts.length
    ? starts.slice(1)
    : stamps.filter(({ event: e }) => e.step === "resume" && e.outcome === "resumed");
  const boundaries = [...resumes.map((s) => s.at), last];
  let from = first,
    longest = 0,
    down = 0;
  for (const boundary of boundaries) {
    const crash = crashes.find((t) => t >= from && t < boundary);
    const end = stamps.find(
      ({ at, event: e }) =>
        at >= from && at <= boundary && e.step === "end_shift" && !e.evidence.target,
    );
    const to = crash ?? end?.at ?? boundary;
    longest = Math.max(longest, to - from);
    down += boundary - to;
    from = boundary;
  }
  return {
    longest,
    down,
    stops: Math.max(resumes.length, crashes.length),
    restarts: resumes.map((s) => s.at),
  };
}
function outages(stamps: Stamp[], last: number) {
  const active = new Set<string>();
  const breaks: Interval[] = [];
  let count = 0,
    since = 0;
  for (const { at, event: e } of stamps) {
    if (e.step !== "outage") continue;
    const key = JSON.stringify([e.evidence.target, e.evidence.step]);
    if (e.outcome !== "started") {
      const ended = active.delete(key);
      if (ended && !active.size) breaks.push({ from: since, to: at });
      continue;
    }
    if (!active.size) since = at;
    if (!active.has(key)) count++;
    active.add(key);
  }
  if (active.size) breaks.push({ from: since, to: last });
  const outageMs = breaks.reduce((sum, b) => sum + b.to - b.from, 0);
  return { outages: count, outageMs, unresolved: active.size, breaks };
}
function pauses(stamps: Stamp[]) {
  const gaps: Interval[] = [];
  let pauseMs = 0,
    pauses = 0,
    previous: Stamp | undefined;
  for (const stamp of stamps) {
    if (previous) {
      const delta = stamp.at - previous.at;
      if (delta > 600000) gaps.push({ from: previous.at, to: stamp.at });
      if (previous.event.step === "pause") {
        pauses++;
        pauseMs += delta;
      }
    }
    previous = stamp;
  }
  return { gaps, pauses, pauseMs };
}
function rework(stamps: Stamp[]) {
  // Use the time to the first decision, not to the subsequent successful merge.
  const claims = new Map<string, number>();
  let ms = 0;
  for (const { at, event: e } of stamps) {
    if (e.type === "replayed") continue;
    const key = JSON.stringify([e.evidence.target, e.batch, e.attempt]);
    if (e.step === "claim") claims.set(key, at);
    if (e.step !== "judge" || e.outcome !== "retry") continue;
    ms += at - (claims.get(key) ?? at);
    claims.delete(key);
  }
  return ms;
}
function activityByLibrary(stamps: Stamp[], first: number, last: number) {
  const spans: (Interval & { library: string })[] = [];
  for (const { at, event } of stamps) {
    const library = event.evidence.target;
    if (!library || spans.at(-1)?.library === library) continue;
    const previous = spans.at(-1);
    if (previous) previous.to = at;
    spans.push({ library, from: previous ? at : first, to: last });
  }
  return spans;
}
function completion(row: Row, stamps: Stamp[]) {
  const finished = row.merged ? "merged" : "parked";
  const step = row.merged ? "merge" : "park";
  const matches = stamps.filter((s) => s.event.outcome === finished);
  return (
    matches.find((s) => s.event.step === step) ?? matches.find((s) => s.event.step === "record")
  );
}
function marks(rows: Row[], stamps: Stamp[]) {
  const work = new Map<string, Stamp[]>();
  const key = (library: string, batch: string) => JSON.stringify([library, batch]);
  for (const stamp of stamps) {
    const { batch, evidence, type } = stamp.event;
    if (!batch || !evidence.target || type === "replayed") continue;
    const id = key(evidence.target, batch);
    const group = work.get(id) ?? [];
    group.push(stamp);
    work.set(id, group);
  }
  return rows
    .flatMap((row) => {
      const { library, pr, merged } = row;
      if (!pr || !(merged || row.waiting) || pr.state === "closed") return [];
      const history = work.get(key(library, row.batchId)) ?? [];
      const finish = completion(row, history);
      if (!finish) return [];
      const start = history.find((s) => s.event.step === "claim");
      const elapsed = start && start.at < finish.at ? finish.at - start.at : null;
      return [{ library, number: pr.number, merged, at: finish.at, elapsed }];
    })
    .toSorted((a, b) => a.at - b.at);
}
export function timeline(
  events: readonly JournalEvent[],
  zone: string,
  crashLog: readonly string[],
  rows: Row[],
) {
  const activity = events.filter((e) => !["reporter", "summary", "build_report"].includes(e.step));
  const stamps = activity
    .flatMap((event) => (event.at ? [{ event, at: Date.parse(event.at) }] : []))
    .filter((s) => Number.isFinite(s.at));
  const first = stamps[0]?.at ?? 0,
    last = stamps.at(-1)?.at ?? first;
  const crashes = crashLog.map((at) => Date.parse(at)).filter(Number.isFinite);
  const final = activity.at(-1);
  const end = final?.step === "end_shift" && !final.evidence.target ? final.outcome : null;
  return {
    zone,
    first,
    last,
    end,
    crashes,
    marks: marks(rows, stamps),
    spans: activityByLibrary(stamps, first, last),
    recorded: stamps.length > 0,
    reworkMs: rework(stamps),
    ...stretches(stamps, crashes, first, last),
    ...outages(stamps, last),
    ...pauses(stamps),
  };
}
// Align to local clock hours, including zones with fractional UTC offsets.
export function hourTicks({ first, last, zone }: ReturnType<typeof timeline>) {
  const minute = 60000;
  const start = Math.floor(first / minute) * minute;
  const minutes = Number(localTime(zone)(start).slice(-2));
  let tick = start - minutes * minute;
  if (tick < first) tick += 60 * minute;
  const ticks: number[] = [];
  for (; tick <= last; tick += 60 * minute) ticks.push(tick);
  return ticks;
}
export function duration(ms: number) {
  if (ms > 0 && ms < 1000) return "under 1 s";
  const h = Math.floor(ms / 3600000),
    min = Math.floor(ms / 60000) % 60,
    sec = Math.floor(ms / 1000) % 60;
  if (h) return min ? `${h} h ${min} min` : `${h} h`;
  return min ? `${min} min` : `${sec} s`;
}
export function localTime(zone: string) {
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
  });
  return (ms: number) => clock.format(ms);
}
