import type { MorningFacts } from "./morning-facts.ts";
import type { Row } from "./morning-rows.ts";

export const htmlText = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const clean = (s: string) =>
  s
    .replaceAll(/\s+/gu, " ")
    .replaceAll(/\b[\da-f]{40,64}\b/gi, (value) => value.slice(0, 8))
    .trim();
function markdownText(s: string) {
  return htmlText(s)
    .replaceAll(/[\\`*|[\]~!]/g, (c) => `&#${c.codePointAt(0)};`)
    .replaceAll(/(^|\s)_(?=\S)/g, "$1&#95;")
    .replaceAll(/(:\/\/|www\.|@)/gi, (c) => `&#${c.codePointAt(0)};${c.slice(1)}`);
}
export function certificate(head: string | null) {
  return head && /^[\da-f]{40,64}$/i.test(head) ? `certificates/${head}.json` : "events.jsonl";
}
export function format(facts: MorningFacts, html: boolean) {
  const text = (s: string) => (html ? htmlText(clean(s)) : markdownText(clean(s)));
  function code(value: string) {
    const name = clean(value);
    if (html) return `<code>${htmlText(name)}</code>`;
    if (!name || /[`|<>]/.test(name)) return text(name);
    return `\`${name}\``;
  }
  function prose(value: string) {
    return clean(value)
      .split(/(`[^`]+`)/g)
      .map((part) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
          return code(part.slice(1, -1));
        return html ? htmlText(part) : markdownText(part);
      })
      .join("");
  }
  function strong(value: string) {
    return html ? `<strong>${text(value)}</strong>` : `**${text(value)}**`;
  }
  function link(label: string, url: string) {
    return html ? `<a href="${htmlText(url)}">${text(label)}</a>` : `[${text(label)}](${url})`;
  }
  function pull({ pr, library, file }: Pick<Row, "pr" | "library" | "file">) {
    if (!pr) return link(file || library, "ledger.md");
    const target = /^https:\/\/[\w.-]+\/[\w./-]+$/.test(pr.url) ? pr.url : "events.jsonl";
    return link(`#${pr.number}`, target);
  }
  function analysis({ library, pr }: Pick<Row, "library" | "pr">) {
    const project = facts.libraries.find((l) => l.name === library)?.project;
    if (!project || !pr || !Number.isSafeInteger(pr.number) || pr.url.startsWith("local:"))
      return "events.jsonl";
    const key = encodeURIComponent(project.toWellFormed())
      .replaceAll("(", "%28")
      .replaceAll(")", "%29");
    return `https://sonarcloud.io/dashboard?id=${key}&pullRequest=${pr.number}`;
  }
  function table(head: string[], rows: string[][]) {
    function cells(tag: string, line: string[]) {
      const content = line.map((v) => `<${tag}>${v}</${tag}>`).join("");
      return `<tr>${content}</tr>`;
    }
    if (html)
      return `<table><thead>${cells("th", head)}</thead><tbody>${rows.map((row) => cells("td", row)).join("")}</tbody></table>`;
    return [head, head.map(() => "---"), ...rows]
      .map((line) => `| ${line.join(" | ")} |`)
      .join("\n");
  }
  return { text, code, prose, strong, link, pull, analysis, table };
}
export type Ink = ReturnType<typeof format>;
export const count = (n: number, singular: string, plural = `${singular}s`) =>
  `${n} ${n === 1 ? singular : plural}`;
export function sonarRemark(message: string) {
  const parameter = /^Remove the unused (?:function )?parameter ["'](\w+)["']\.?$/i.exec(
    message,
  )?.[1];
  if (parameter) return `asks to remove the unused parameter \`${parameter}\`.`;
  return `reports “${clip(message, 100)}”`;
}
export function clip(s: string, max = 140) {
  const text = s.trim().replaceAll(/\s+/gu, " ");
  if (text.length <= max) return text;
  let sentence = "",
    words = "",
    inCode = false;
  // Only a space outside inline code can end a word or sentence. Look at the
  // following space too, so a sentence ending exactly at the limit still fits.
  for (const match of text.slice(0, max + 1).matchAll(/[` ]/g)) {
    if (match[0] === "`") inCode = !inCode;
    if (inCode || match[0] !== " ") continue;
    const prefix = text.slice(0, match.index);
    if (/[.?!][”’"')]*$/.test(prefix) && !/\b(?:e\.g|i\.e|etc)\.$/i.test(prefix)) sentence = prefix;
    if (prefix.length + 2 <= max) words = prefix;
  }
  if (sentence) return sentence;
  return words ? `${words} …` : "…";
}
