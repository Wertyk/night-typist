import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Surveyor, WitnessBench } from "@night-typist/application";
import { z } from "zod";
import type { Target } from "../config.ts";
import { Misconfiguration } from "../failures.ts";
import { git, gitObjectId } from "../git-workbench/index.ts";
import { whileLocked } from "../housekeeping.ts";
import { command } from "../process.ts";
import {
  checkoutPath,
  fileGlobs,
  interpreters,
  type PythonOptions,
  pythonFlags,
  selectionFlags,
  surveyedPython,
} from "./python.ts";

const fn = z.object({ qualname: z.string(), line: z.number(), annotated: z.boolean() });
const survey = z.object({
  schema_version: z.literal(1),
  sha: z.string(),
  available_versions: z.array(z.string()).optional(),
  interpreters: interpreters.optional(),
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
  imported_versions: z.array(z.string()).optional(),
  static_only_versions: z.array(z.string()).optional(),
  verdict: z.enum(["certified", "rejected", "needs_human"]),
  ast_sha256: z.string(),
  file_sha256: z.string(),
  any_count: z.number(),
  new_places: z.array(z.string()).optional(),
  new_any_places: z.array(z.string()).optional(),
  tools: z.record(z.string(), z.string()),
  functions: z.array(
    fn.extend({ witnessed: z.boolean(), any_places: z.array(z.string()).optional() }),
  ),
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
type Options = PythonOptions & {
  repo: string;
  files: string | string[];
  pythonPath?: string[];
  minPython: string;
  tests: string | string[];
  witnessProject?: string;
  stubs?: Target["stubs"];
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
export function witnessCli(options: Options) {
  let paths = options[surveyedPython];
  const prefix = [
    "run",
    "--frozen",
    "--project",
    resolve(options.witnessProject ?? "witness"),
    "--",
  ];
  function run(args: string[]) {
    return whileLocked(
      () => command("uv", [...prefix, "witness", ...args], process.cwd(), {}, 1_800_000),
      /directory not empty|resource busy|ENOTEMPTY|EBUSY/i,
    );
  }
  async function invoke<T>(args: string[], decode: (text: string, code: number) => T) {
    for (let i = 0; i < 2; i++) {
      const { code, stdout, stderr } = await run(args);
      if (code === 2) {
        // Forward only the machine prerequisite, never arbitrary tool diagnostics.
        const missing = /^witness failed: missing Python interpreter for ([\d., ]+)$/m.exec(stderr);
        if (args[0] === "survey" && missing)
          throw new Misconfiguration(`Missing Python interpreter for ${missing[1]}.`);
        const installed =
          /^witness failed: (stub package [\w.-]+ is installed in the Witness environment)$/m.exec(
            stderr,
          );
        if (args[0] === "survey" && installed)
          throw new Misconfiguration(installed[1] ?? "Unexpected stub package");
        continue;
      }
      try {
        return decode(stdout, code);
      } catch {
        /* Missing or malformed evidence is a verifier failure. */
      }
    }
    throw new WitnessError();
  }
  const cli = {
    async survey(preflight = false) {
      // A regular survey lists what is installed. Doctor requires a complete matrix.
      const required = preflight
        ? ["--min-python", options.minPython, ...pythonFlags(options, {})]
        : [];
      return invoke(
        [
          "survey",
          "--repo",
          resolve(options.repo),
          ...fileGlobs(options.files),
          ...selectionFlags(options.repo, options.pythonPath),
          ...required,
          ...(preflight && options.stubs ? ["--forbid-stubs", options.stubs.package] : []),
        ],
        (text, code) => {
          if (code !== 0) throw new WitnessError();
          const data = survey.parse(JSON.parse(text));
          paths ??= data.interpreters;
          return {
            sha: data.sha,
            ...(data.interpreters && { interpreters: data.interpreters }),
            ...(data.available_versions && { availableVersions: data.available_versions }),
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
      gitObjectId(headSha);
      const target = checkoutPath(tree.path, file);
      const baseSha = gitObjectId(await git(tree.path, "rev-parse", "--verify", "HEAD^"));
      // Recovery can recheck a moved-base merge before doctor or planning runs.
      if (!paths) await cli.survey();
      return invoke(
        [
          "certify",
          "--repo",
          resolve(tree.path),
          "--base",
          baseSha,
          "--head",
          headSha,
          "--file",
          target,
          "--min-python",
          options.minPython,
          ...pythonFlags(options, paths),
          ...selectionFlags(tree.path, options.pythonPath, options.tests),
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
            ...(c.imported_versions && { importedVersions: c.imported_versions }),
            ...(c.static_only_versions && { staticOnlyVersions: c.static_only_versions }),
            verdict: c.verdict,
            astSha256: c.ast_sha256,
            fileSha256: c.file_sha256,
            anyCount: c.any_count,
            tools: c.tools,
            ...(c.new_places && { newPlaces: c.new_places }),
            ...(c.new_any_places && { newAnyPlaces: c.new_any_places }),
            functions: c.functions.map(({ any_places, ...record }) => ({
              ...record,
              ...(any_places && { anyPlaces: any_places }),
            })),
            reasons: c.reasons,
            checks: c.checks,
          };
        },
      );
    },
  } satisfies Surveyor & WitnessBench;
  return cli;
}
