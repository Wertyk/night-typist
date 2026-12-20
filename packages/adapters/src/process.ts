import { execFile } from "node:child_process";
import { accessSync, constants, lstatSync, realpathSync, type Stats, statSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { promisify } from "node:util";

export function childEnv() {
  return {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: process.env.HOME ?? "",
    ...(process.env.TMPDIR ? { TMPDIR: process.env.TMPDIR } : {}),
    LANG: "en_US.UTF-8",
  };
}

type Tool = "git" | "uv";
const tools = new Map<Tool, { search: string; file: string }>();
class ToolLookupError extends Error {
  readonly refused: boolean;
  constructor(tool: Tool, reason?: string) {
    super(reason ?? `${tool} not found on PATH`);
    this.refused = reason !== undefined;
  }
}
function checkOwner(path: string, stat: Stats) {
  if (stat.uid !== 0 && stat.uid !== process.getuid?.())
    throw new Error(`${path} is not owned by you or root`);
}
function checkMode(path: string, stat: Stats) {
  if (stat.mode & 0o002) throw new Error(`${path} is writable by everybody`);
}
function candidate(dir: string, entry: string) {
  let link: Stats | undefined;
  try {
    link = lstatSync(entry, { throwIfNoEntry: false });
  } catch {
    // An unsearchable PATH directory is not evidence that the tool exists.
    return;
  }
  if (!link) return;
  checkOwner(entry, link);
  checkMode(dir, statSync(dir));
  // Pin the actual binary behind package manager links, not the link itself.
  const file = realpathSync(entry);
  const binary = statSync(file);
  if (!binary.isFile()) throw new Error(`${file} is not a regular file`);
  checkOwner(file, binary);
  checkMode(file, binary);
  const parent = dirname(file);
  const folder = statSync(parent);
  checkOwner(parent, folder);
  checkMode(parent, folder);
  accessSync(file, constants.X_OK);
  return file;
}
function refusal(entry: string, error: NodeJS.ErrnoException) {
  if (error.code === "ENOENT") return `${entry} is a dangling link`;
  if (error.syscall === "access") return `${error.path} is not executable`;
  return error.message;
}
export function executable(tool: Tool, search = childEnv().PATH) {
  const cached = tools.get(tool);
  if (cached?.search === search) return cached.file;
  let reason: string | undefined;
  for (const dir of search.split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const entry = join(dir, tool);
    try {
      const file = candidate(dir, entry);
      if (!file) continue;
      tools.set(tool, { search, file });
      return file;
    } catch (error) {
      reason ??= refusal(entry, error as NodeJS.ErrnoException);
    }
  }
  throw new ToolLookupError(tool, reason);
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
    const environment = { ...childEnv(), ...env };
    const file =
      program === "git" || program === "uv" ? executable(program, environment.PATH) : program;
    const { stdout, stderr } = await exec(file, args, {
      cwd,
      env: environment,
      timeout,
      maxBuffer: 32 * 1024 * 1024,
    });
    return { code: 0, stdout, stderr };
  } catch (err) {
    if (err instanceof ToolLookupError)
      return { code: 2, stdout: "", stderr: err.message, refused: err.refused };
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
