import { execFile } from "node:child_process";
import { promisify } from "node:util";

export function childEnv() {
  return {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: process.env.HOME ?? "",
    ...(process.env.TMPDIR ? { TMPDIR: process.env.TMPDIR } : {}),
    LANG: "en_US.UTF-8",
  };
}
const exec = promisify(execFile);
export async function command(
  program: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
  timeout = 120_000,
) {
  try {
    const { stdout, stderr } = await exec(program, args, {
      cwd,
      env: { ...childEnv(), ...env },
      timeout,
      maxBuffer: 32 * 1024 * 1024,
    });
    return { code: 0, stdout, stderr };
  } catch (err) {
    const error = err as {
      code?: number | string;
      stdout: string;
      stderr: string;
      killed?: boolean;
    };
    return {
      code: typeof error.code === "number" ? error.code : 2,
      stdout: error.stdout ?? "",
      stderr: error.killed ? "timeout" : (error.stderr ?? ""),
    };
  }
}
