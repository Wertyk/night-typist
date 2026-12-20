import { z } from "zod";
import { Misconfiguration } from "./failures.ts";
import { readJson } from "./journal/index.ts";
import { type PythonOptions, pythonVersion, staticOnlyPython } from "./witness-cli/python.ts";

const paths = z
  .array(
    z
      .string()
      .min(1)
      .refine((p) => !p.startsWith("/") && !p.split("/").includes("..")),
  )
  .nonempty();
export const recordedTarget = z
  .object({
    name: z.string().regex(/^[a-zA-Z0-9][\w.-]*$/),
    fork: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
    base: z.string().regex(/^\w[\w./-]*$/),
    project: z.string().min(1),
    files: paths,
    tests: paths,
    pythonPath: paths.default(["."]),
    minPython: pythonVersion,
    staticOnlyPython,
    maxFunctions: z.number().int().min(1).max(5),
  })
  .refine(
    ({ minPython, staticOnlyPython }) =>
      !staticOnlyPython ||
      staticOnlyPython.every((v) => Number(v.slice(2)) >= Number(minPython.slice(2))),
    { path: ["staticOnlyPython"], message: "Must be within the promised Python versions" },
  );
const target = recordedTarget.safeExtend({
  stubs: z
    .object({
      package: z.string().regex(/^[a-zA-Z0-9][\w.-]*$/),
      version: z.string().regex(/^\d[\w.+-]*$/),
      sha256: z.array(z.string().regex(/^[a-f0-9]{64}$/i)).nonempty(),
    })
    .optional(),
  email: z
    .string()
    .regex(/^[\w.+-]+@users\.noreply\.github\.com$/)
    .default("Wertyk@users.noreply.github.com"),
  gateTimeoutMs: z.number().int().positive().default(300000),
  recordings: z.string().optional(),
  witnessProject: z.string().default("witness"),
});
export const opinionTargets = z.array(target);
export type Target = z.infer<typeof target> & PythonOptions;
export type ShiftConfig = {
  tokenBudget: number;
  targets: (Target | { name: string; error: string })[];
};
export function readShift(path: string): ShiftConfig {
  let input: unknown;
  try {
    input = readJson(path);
  } catch (error) {
    const reason = error instanceof SyntaxError ? "invalid JSON" : "cannot read the file";
    throw new Misconfiguration(`Invalid shift configuration: ${reason}.`);
  }
  const raw = z
    .looseObject({
      targets: z.array(z.unknown()).nonempty(),
      tokenBudget: z.number().int().positive().default(Number.MAX_SAFE_INTEGER),
    })
    .safeParse(input);
  if (!raw.success)
    throw new Misconfiguration("Expected a non-empty targets list and a positive token budget.");
  const { targets, tokenBudget, ...defaults } = raw.data;
  const names = new Set<string>();
  return {
    tokenBudget,
    targets: targets.map((value, index) => {
      const item = z.record(z.string(), z.unknown()).safeParse(value).data ?? {};
      const result = target.safeParse({ ...defaults, ...item });
      if (!result.success)
        return {
          name: typeof item.name === "string" ? item.name : `target ${index + 1}`,
          error: `Invalid target fields: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`,
        };
      const name = result.data.name.toLowerCase();
      if (
        names.has(name) ||
        ["shift.lock", "state.sqlite", "state.sqlite-wal", "state.sqlite-shm"].includes(name)
      )
        return { name, error: "Duplicate or reserved target name" };
      names.add(name);
      return result.data;
    }),
  };
}
