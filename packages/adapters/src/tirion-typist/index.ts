import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createShellSubagentProfile,
  LocalSandbox,
  SubagentSupervisor,
} from "@future-agi/omega-core";
import type { CodeTypist, TypistResult, Worktree } from "@night-typist/application";
import { z } from "zod";
import { childEnv, command } from "../process.ts";

const tokens = z.object({
  input_tokens: z.number().nullish(),
  output_tokens: z.number().nullish(),
  total_tokens: z.number().nullish(),
});
const schema = z.object({
  incomplete: z.object({ reason: z.string().nullish() }).nullish(),
  outcome: z.object({ status: z.string(), reason: z.string().nullish() }).nullish(),
  error: z.string().nullish(),
  usage: tokens.nullish(),
  cost: tokens.nullish(),
  retry_after_ms: z.number().nonnegative().optional(),
});
function parse(text: string) {
  try {
    return schema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}
export function parseResult(code: number, stdout: string, stderr: string): TypistResult {
  const result = parse(stdout);
  const usage = result?.usage ?? result?.cost;
  const tokensUsed =
    usage?.total_tokens ?? (usage?.input_tokens ?? 0) + (usage?.output_tokens ?? 0);
  const message =
    result?.error ||
    result?.outcome?.reason ||
    result?.incomplete?.reason ||
    `Typist exited ${code}`;
  if (
    code === 75 ||
    /usage[ _-]?limit|rate[ _-]?limit|quota exceeded|connection lost|too many requests/i.test(
      `${message} ${stderr}`,
    )
  ) {
    const retryAfterMs = result?.retry_after_ms;
    return retryAfterMs === undefined
      ? { kind: "unavailable", tokensUsed }
      : { kind: "unavailable", tokensUsed, retryAfterMs };
  }
  const complete =
    code === 0 && ["complete", "completed", "success"].includes(result?.outcome?.status ?? "");
  return { kind: complete ? "complete" : "incomplete", tokensUsed, message: message.slice(0, 500) };
}
export function pidFile(state: string, tree: Worktree) {
  const dir = join(state, "pids");
  mkdirSync(dir, { recursive: true });
  return join(dir, `${basename(tree.path)}.pid`);
}
// In a managed shell the ps shim needs its process-inspection context. It
// must not be forwarded to the Typist, Git or the verifier.
export function processInspectionEnv(): Record<string, string> {
  const { TIRION_PS_SOCKET, TIRION_PS_KEY } = process.env;
  return TIRION_PS_SOCKET && TIRION_PS_KEY ? { TIRION_PS_SOCKET, TIRION_PS_KEY } : {};
}
export async function stopTypist(state: string, tree: Worktree) {
  const file = pidFile(state, tree);
  if (!existsSync(file)) return;
  const pid = Number(readFileSync(file, "utf8"));
  async function ours() {
    if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid) return false;
    const ps = await command(
      "ps",
      ["-ww", "-p", String(pid), "-o", "command="],
      state,
      processInspectionEnv(),
    );
    return ps.code === 0 && ps.stdout.includes(tree.path);
  }
  try {
    if (!(await ours())) return;
    process.kill(pid, "SIGTERM");
    for (let i = 0; i < 10; i++) {
      await wait(100);
      if (!(await ours())) return;
    }
    if (await ours()) process.kill(pid, "SIGKILL");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  } finally {
    rmSync(file, { force: true });
  }
}
const root = resolve(import.meta.dirname, "../../../..");
export function tirionTypist(state: string): CodeTypist {
  return {
    stop: (tree) => stopTypist(state, tree),
    async run(brief, tree) {
      const file = pidFile(state, tree);
      const timeoutMs = 1_260_000;
      const profile = createShellSubagentProfile({
        id: "typist",
        name: "Typist",
        command: "/bin/sh",
        args: [
          join(root, "bin/typist.sh"),
          file,
          "--in-process",
          "--cd",
          tree.path,
          "--prompt",
          "-",
          "--format",
          "result-json",
          "--prompt-permission-mode",
          "fail-on-ask",
          "--no-subagents",
          "--no-memory-auto-save",
          "--max-model-requests",
          "60",
          "--timeout",
          "1200",
        ],
        env: { ...childEnv(), TIRION_SETTINGS_PATH: join(root, "config/typist.toml") },
        timeoutMs,
      });
      const sandbox = new LocalSandbox({
        mode: "local",
        root: tree.path,
        inheritEnv: false,
        timeoutMs,
      });
      const supervisor = new SubagentSupervisor();
      try {
        const job = await supervisor.start({
          task: "Add type annotations",
          profile,
          sandbox,
          stdin: brief,
          timeoutMs,
        });
        const { result, error } = await supervisor.wait(job.id);
        if (!result) throw new Error(error ?? "Typist failed to start");
        return parseResult(result.exitCode, result.stdout, result.stderr);
      } finally {
        supervisor.dispose();
        await stopTypist(state, tree);
      }
    },
  };
}
