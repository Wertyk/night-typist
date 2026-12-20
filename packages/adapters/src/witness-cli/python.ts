import { isAbsolute } from "node:path";
import { z } from "zod";

export const pythonVersion = z.string().regex(/^3\.(?:[789]|1[0-4])$/);
export const interpreters = z.record(pythonVersion, z.string().refine(isAbsolute));
export type Interpreters = z.infer<typeof interpreters>;

// The crew spreads the checked target into both adapters. Keep host paths out of
// JSON (including the shift's configuration hash), and out of user input.
export const surveyedPython = Symbol("Witness interpreter inventory");
export type PythonOptions = {
  staticOnlyPython?: readonly string[] | undefined;
  [surveyedPython]?: Interpreters;
};

export function pythonFlags(options: PythonOptions, paths = options[surveyedPython]) {
  return [
    ...(options.staticOnlyPython ?? []).flatMap((v) => ["--static-only", v]),
    ...Object.entries(paths ?? {}).flatMap(([v, path]) => ["--interpreter", `${v}=${path}`]),
  ];
}
