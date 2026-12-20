import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Opinion } from "@night-typist/application";
import { z } from "zod";
import type { Target } from "../config.ts";
import { command } from "../process.ts";

const verdict = z.enum(["same", "wider", "narrower", "different", "gave_up", "open", "missing"]);
const sha = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i);
const comparison = z
  .object({
    schema_version: z.literal(1),
    base: sha,
    head: sha,
    stubs: z.object({ package: z.string(), version: z.string() }),
    totals: z.record(verdict, z.number().int().nonnegative()),
    places: z.array(
      z.object({
        file: z.string(),
        qualname: z.string(),
        line: z.number().int().positive(),
        place: z.string(),
        ours: z.string(),
        theirs: z.string().nullable(),
        verdict,
      }),
    ),
  })
  .refine((data) =>
    verdict.options.every(
      (v) => data.totals[v] === data.places.filter((p) => p.verdict === v).length,
    ),
  );

export function readOpinion(data: unknown): Opinion {
  return comparison.parse(data);
}

async function run(args: string[]) {
  const result = await command("uv", args, process.cwd(), {}, 1_800_000);
  if (result.code !== 0)
    throw new Error(
      `Could not ${args[0] === "pip" ? "verify pinned stubs" : "run Witness"}: ${result.stderr.trim()}`,
    );
  return result.stdout;
}
export async function compareStubs(
  root: string,
  target: Target,
  repo: string,
  base: string,
  head: string,
) {
  const pin = target.stubs;
  if (!pin) throw new Error("Missing stub pin");
  const folder = join(root, ".local", "stubs");
  mkdirSync(folder, { recursive: true });
  const dir = mkdtempSync(join(folder, `${target.name}-`));
  const requirements = join(dir, "requirements.txt");
  const hashes = pin.sha256.map((h) => `--hash=sha256:${h}`).join(" ");
  writeFileSync(requirements, `${pin.package}==${pin.version} ${hashes}\n`);
  await run([
    "pip",
    "install",
    "--python",
    resolve(target.witnessProject, ".venv/bin/python"),
    "--target",
    dir,
    "--no-deps",
    "--only-binary",
    ":all:",
    "--require-hashes",
    "-r",
    requirements,
  ]);
  const text = await run([
    "run",
    "--project",
    target.witnessProject,
    "witness",
    "compare",
    "--repo",
    repo,
    "--base",
    base,
    "--head",
    head,
    "--stubs",
    dir,
    "--min-python",
    target.minPython,
    ...target.files.flatMap((p) => ["--files", p]),
    ...target.pythonPath.filter((p) => p !== ".").flatMap((p) => ["--python-path", p]),
  ]);
  const data = readOpinion(JSON.parse(text));
  if (
    data.base !== base ||
    data.head !== head ||
    data.stubs.package !== pin.package ||
    data.stubs.version !== pin.version
  )
    throw new Error(`Unexpected comparison for ${target.name}`);
  return data;
}

const delta = z.object({ new_places: z.array(z.string()), new_any_places: z.array(z.string()) });
export async function mergedHints(repo: string, file: string, head: string) {
  const text = await run([
    "run",
    "--project",
    "witness",
    "witness",
    "hints",
    "--repo",
    repo,
    "--head",
    sha.parse(head),
    "--file",
    file,
  ]);
  const data = delta.parse(JSON.parse(text));
  return {
    newHints: data.new_places.length,
    any: data.new_any_places.length,
    anyPlaces: data.new_any_places,
  };
}
