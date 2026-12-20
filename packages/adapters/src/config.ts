import { z } from "zod";
import { readJson } from "./journal/index.ts";

const target = z.object({
  fork: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  base: z.string().regex(/^[\w][\w./-]*$/),
  project: z.string().min(1),
  files: z.string().min(1),
  tests: z.string().min(1),
  minPython: z.string().regex(/^3\.\d+$/),
  maxFunctions: z.number().int().min(1).max(5),
  email: z.string().regex(/^[\w.+-]+@users\.noreply\.github\.com$/),
  tokenBudget: z.number().int().positive().default(Number.MAX_SAFE_INTEGER),
  gateTimeoutMs: z.number().int().positive().default(300000),
  recordings: z.string().optional(),
  witnessProject: z.string().default("witness"),
});
export function readTarget(path: string) {
  return target.parse(readJson(path));
}
