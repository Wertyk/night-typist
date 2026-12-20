import { accessSync, constants, lstatSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { command, executable } from "../process.ts";

export const pythonVersion = z.string().regex(/^3\.(?:[789]|1[0-4])$/);
export const staticOnlyPython = z.array(pythonVersion).optional();
export const interpreters = z.record(pythonVersion, z.string().refine(isAbsolute));
export type Interpreters = z.infer<typeof interpreters>;

// The crew spreads the checked target into both adapters. Keep host paths out of
// JSON (including the shift's configuration hash), and out of user input.
export const surveyedPython = Symbol("Witness interpreter inventory");
export type PythonOptions = {
  staticOnlyPython?: Readonly<z.infer<typeof staticOnlyPython>>;
  [surveyedPython]?: Interpreters;
};

export function missingPython(target: PythonOptions & { minPython: string }, available: string[]) {
  const missing = [];
  for (let minor = Number(target.minPython.slice(2)); minor <= 14; minor++) {
    const version = `3.${minor}`;
    if (!available.includes(version) && !target.staticOnlyPython?.includes(version))
      missing.push(version);
  }
  return missing;
}

const installations = z.array(
  z.object({
    implementation: z.string(),
    variant: z.string(),
    version: z.string(),
    path: z.string().nullable(),
  }),
);
function usable(project: string, entry: string | null) {
  if (!entry) return false;
  const path = resolve(project, entry);
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

// Match witness.checks.imports.interpreters: a system Python on PATH doesn't count.
export async function managedPython(project: string, tmpdir: string) {
  const result = await command(
    executable("uv"),
    [
      "python",
      "list",
      "--offline",
      "--no-config",
      "--only-installed",
      "--managed-python",
      "--output-format",
      "json",
    ],
    project,
    { TMPDIR: tmpdir, PATH: "" },
  );
  if (result.code !== 0) throw new Error(`uv python list failed: ${result.stderr.trim()}`);
  try {
    return installations
      .parse(JSON.parse(result.stdout))
      .filter(
        (p) => p.implementation === "cpython" && p.variant === "default" && usable(project, p.path),
      )
      .map((p) => p.version.split(".", 2).join("."));
  } catch {
    throw new Error("Could not read the installed Python versions from uv python list.");
  }
}

function inside(base: string, target: string) {
  const part = relative(base, target);
  if (part === ".." || part.startsWith(`..${sep}`) || isAbsolute(part))
    throw new Error("Path outside checkout");
}

// Keep the logical name for Git, but check existing ancestors too: deleted
// files and paths in a historical checkout need not exist in this one.
export function checkoutPath(repo: string, name: string) {
  const root = resolve(repo);
  const path = resolve(root, name);
  inside(root, path);
  let parent = path;
  while (parent !== root && !lstatSync(parent, { throwIfNoEntry: false })) parent = dirname(parent);
  if (parent !== root) inside(realpathSync(root), realpathSync(parent));
  return path;
}

export function selectionFlags(repo: string, roots: string[] = [], tests: string | string[] = []) {
  return [
    ...[tests].flat().flatMap((t) => ["--tests", checkoutPath(repo, t)]),
    ...(roots.length === 1 && roots[0] === "."
      ? []
      : roots.flatMap((p) => ["--python-path", checkoutPath(repo, p)])),
  ];
}

// Globs are patterns, not filesystem operands: keep them checkout-relative.
export function fileGlobs(patterns: string | string[]) {
  return [patterns].flat().flatMap((p) => (p.startsWith("-") ? [`--files=${p}`] : ["--files", p]));
}

export function pythonFlags(options: PythonOptions, paths = options[surveyedPython]) {
  return [
    ...(options.staticOnlyPython ?? []).flatMap((v) => ["--static-only", v]),
    ...Object.entries<string>(interpreters.parse(paths ?? {})).flatMap(([v, path]) => [
      "--interpreter",
      `${v}=${path}`,
    ]),
  ];
}
