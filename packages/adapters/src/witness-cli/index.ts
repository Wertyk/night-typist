import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Surveyor, WitnessBench } from "@night-typist/application";
import { z } from "zod";
import { Misconfiguration } from "../failures.ts";
import { git } from "../git-workbench/index.ts";
import { whileLocked } from "../housekeeping.ts";
import { command } from "../process.ts";

const fn = z.object({ qualname: z.string(), line: z.number(), annotated: z.boolean() });
const survey = z.object({
  schema_version: z.literal(1),
  sha: z.string(),
  files: z.array(
    z.object({
      path: z.string(),
      content_hash: z.string(),
      reads_annotations: z.boolean(),
      functions: z.array(fn.extend({ complexity: z.number() })),
    }),
  ),
});
const certificate = z.object({
  schema_version: z.literal(1),
  head_sha: z.string(),
  base_sha: z.string(),
  file: z.string(),
  min_python: z.string(),
  verdict: z.enum(["certified", "rejected", "needs_human"]),
  ast_sha256: z.string(),
  file_sha256: z.string(),
  any_count: z.number(),
  tools: z.record(z.string(), z.string()),
  functions: z.array(fn.extend({ witnessed: z.boolean() })),
  checks: z.array(z.object({ name: z.string(), status: z.enum(["passed", "failed", "skipped"]) })),
  reasons: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      line: z.number().nullable(),
      function: z.string().nullable(),
    }),
  ),
});
type Options = {
  repo: string;
  files: string | string[];
  pythonPath?: string[];
  minPython: string;
  tests: string | string[];
  witnessProject?: string;
};
export class WitnessError extends Error {
  constructor() {
    super("witness_error");
  }
}
export function checkWitness(project: string) {
  const manifest = join(project, "pyproject.toml");
  if (!existsSync(manifest) || !/^witness\s*=/m.test(readFileSync(manifest, "utf8")))
    throw new Misconfiguration(`Missing Witness CLI at ${project}`);
  return project;
}
export function witnessCli(options: Options): Surveyor & WitnessBench {
  const flags = (key: string, values: string | string[]) =>
    [values].flat().flatMap((v) => [key, v]);
  const roots = flags(
    "--python-path",
    options.pythonPath?.length === 1 && options.pythonPath[0] === "."
      ? []
      : (options.pythonPath ?? []),
  );
  const prefix = ["run", "--frozen", "--project", options.witnessProject ?? "witness"];
  async function run(args: string[]) {
    return whileLocked(
      () => command("uv", [...prefix, "witness", ...args], process.cwd(), {}, 1_800_000),
      /directory not empty|resource busy|ENOTEMPTY|EBUSY/i,
    );
  }
  async function invoke<T>(args: string[], decode: (text: string, code: number) => T) {
    for (let i = 0; i < 2; i++) {
      const { code, stdout } = await run(args);
      if (code === 2) continue;
      try {
        return decode(stdout, code);
      } catch {
        /* Missing or malformed evidence is a verifier failure. */
      }
    }
    throw new WitnessError();
  }
  return {
    async survey() {
      return invoke(
        ["survey", "--repo", options.repo, ...flags("--files", options.files), ...roots],
        (text, code) => {
          if (code !== 0) throw new WitnessError();
          const data = survey.parse(JSON.parse(text));
          return {
            sha: data.sha,
            files: data.files.map((f) => ({
              path: f.path,
              contentHash: f.content_hash,
              readsAnnotations: f.reads_annotations,
              functions: f.functions,
            })),
          };
        },
      );
    },
    async certify(tree, file, headSha) {
      const baseSha = await git(tree.path, "rev-parse", `${headSha}^`);
      return invoke(
        [
          "certify",
          "--repo",
          tree.path,
          "--base",
          baseSha,
          "--head",
          headSha,
          "--file",
          file,
          "--min-python",
          options.minPython,
          ...flags("--tests", options.tests),
          ...roots,
        ],
        (text, code) => {
          const c = certificate.parse(JSON.parse(text));
          if (
            { certified: 0, rejected: 1, needs_human: 3 }[c.verdict] !== code ||
            c.head_sha !== headSha ||
            c.base_sha !== baseSha ||
            c.file !== file ||
            c.min_python !== options.minPython
          )
            throw new WitnessError();
          return {
            schemaVersion: c.schema_version,
            headSha,
            baseSha,
            file,
            minPython: c.min_python,
            verdict: c.verdict,
            astSha256: c.ast_sha256,
            fileSha256: c.file_sha256,
            anyCount: c.any_count,
            tools: c.tools,
            functions: c.functions,
            reasons: c.reasons,
            checks: c.checks,
          };
        },
      );
    },
  };
}
