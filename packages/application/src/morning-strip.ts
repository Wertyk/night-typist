import type { MorningFacts } from "./morning-facts.ts";
import { clip, count, htmlText, type Ink } from "./morning-format.ts";
import { hourTicks, localTime } from "./morning-time.ts";

type Time = MorningFacts["time"];
type Scale = (at: number) => number;
const left = 34,
  right = 946;
// Presentation attributes keep the picture legible in PDF engines that render
// inline SVG separately, without the page's theme variables.
const label = (x: number, y: number, text: string) =>
  `<text text-anchor="middle" x="${x}" y="${y}">${htmlText(text)}</text>`;
function hours(t: Time, x: Scale) {
  const clock = localTime(t.zone);
  const ticks = hourTicks(t);
  const labels = [t.first, ...ticks.filter((at) => at > t.first && at < t.last), t.last];
  let last = -100;
  return labels
    .map((at) => {
      const pos = x(at);
      const rule = `<line class="hour" stroke="#899797" stroke-dasharray="3 3" x1="${pos}" x2="${pos}" y1="23" y2="73"/>`;
      const nearHour = at === t.first && ticks.some((hour) => hour > at && x(hour) - pos < 62);
      if (pos - last < 62 || nearHour) return rule;
      last = pos;
      return rule + label(pos, 15, clock(at));
    })
    .join("");
}
function track(t: Time, x: Scale) {
  const clock = localTime(t.zone);
  let start = left;
  const parts = [];
  for (const gap of t.breaks ?? []) {
    const from = x(gap.from),
      to = x(gap.to);
    parts.push(`<path class="rail" stroke="#9aa8a6" stroke-width="4" d="M${start} 50H${from}"/>`);
    parts.push(
      `<path class="outage" stroke="#c76a30" stroke-width="3" d="M${from} 45l-4 10M${to} 45l-4 10"><title>Outage ${clock(gap.from)}–${clock(gap.to)}</title></path>`,
    );
    start = to;
  }
  parts.push(`<path class="rail" stroke="#9aa8a6" stroke-width="4" d="M${start} 50H${right}"/>`);
  return parts.join("");
}
function outcomes(t: Time, x: Scale) {
  const clock = localTime(t.zone);
  return t.marks
    .map((m) => {
      const title = htmlText(
        `${clock(m.at)} · ${m.library} #${m.number} ${m.merged ? "merged" : "waiting"}`,
      );
      const pos = x(m.at);
      if (m.merged)
        return `<line class="merged" stroke="#338878" stroke-width="1.7" x1="${pos}" x2="${pos}" y1="37" y2="63"><title>${title}</title></line>`;
      return `<path class="waiting" fill="#c76a30" d="M${pos} 23l7 7 -7 7 -7 -7Z"><title>${title}</title></path>`;
    })
    .join("");
}
function stops(t: Time, x: Scale) {
  const clock = localTime(t.zone);
  const crashes = t.crashes.map(
    (at) =>
      `<path class="crash" fill="none" stroke="#c76a30" stroke-width="3" transform="translate(${x(at)} 68)" d="M-5 -5L5 5M-5 5L5 -5"><title>Crash ${clock(at)}</title></path>`,
  );
  const starts = t.restarts.map(
    (at) =>
      `<path class="restart" fill="#c76a30" transform="translate(${x(at)} 68)" d="M-4 -6L6 0-4 6Z"><title>Restart ${clock(at)}</title></path>`,
  );
  return [...crashes, ...starts].join("");
}
function libraries(t: Time, x: Scale) {
  const lanes: number[] = [];
  const labels = t.spans.map(({ from, to, library }) => {
    const name = clip(library, 32);
    const width = 5 * name.length + 8;
    const center = Math.min(980 - width, Math.max(width, (x(from) + x(to)) / 2));
    const lane = lanes.findIndex((end) => end < center - width);
    const level = lane < 0 ? lanes.length : lane;
    lanes[level] = center + width;
    const y = 82 + level * 23;
    return `<path class="span" fill="none" stroke="#899797" d="M${x(from)} ${y - 4}V${y}H${x(to)}V${y - 4}"/>${label(center, y + 17, name)}`;
  });
  return { labels: labels.join(""), height: 86 + 23 * lanes.length };
}
function summary(t: Time) {
  const merged = t.marks.filter((m) => m.merged).length;
  const parts = [`${merged} merged`, `${t.marks.length - merged} waiting`];
  if (t.outages) parts.push(count(t.outages, "outage"));
  if (t.crashes.length) parts.push(count(t.crashes.length, "crash", "crashes"));
  if (t.restarts.length) parts.push(count(t.restarts.length, "restart"));
  return `Timed pull requests: ${parts.join(", ")}.`;
}
export function nightStrip(t: Time, ink: Ink, html: boolean) {
  if (!t.recorded || !t.marks || t.last <= t.first) return "";
  const text = summary(t);
  const link = ink.link("Night at a glance", "ledger.md#night-at-a-glance");
  if (!html) return `${link} · ${text}`;
  const x: Scale = (at) =>
    Number(
      (
        left +
        (right - left) * Math.max(0, Math.min(1, (at - t.first) / (t.last - t.first)))
      ).toFixed(2),
    );
  const { labels, height } = libraries(t, x);
  const key = ["│ Merged"];
  if (t.marks.some((m) => !m.merged)) key.push("◆ Waiting");
  if (t.outages) key.push("// Outage");
  if (t.crashes.length) key.push("× Crash");
  if (t.restarts.length) key.push("▶ Restart");
  return `<figure><figcaption>${link}<span>${key.join("　")}</span></figcaption><div class="strip"><svg viewBox="0 0 980 ${height}" fill="#748585" font-size="15" font-family="monospace" role="img" aria-labelledby="strip-title"><title id="strip-title">${text} See the ledger for each time.</title>${hours(t, x)}${track(t, x)}${outcomes(t, x)}${stops(t, x)}${labels}</svg></div></figure>`;
}
