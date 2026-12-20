import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createShellSubagentProfile,
  LocalSandbox,
  SubagentSupervisor,
} from "@future-agi/omega-core";
import {
  type CodeTypist,
  type Journal,
  type TypistResult,
  tokenSpend,
  type Worktree,
} from "@night-typist/application";
import { z } from "zod";
import { Misconfiguration, Outage } from "../failures.ts";
import { housekeeping, removeTemporary } from "../housekeeping.ts";
import { command } from "../process.ts";
import { type RoomOptions, room, root } from "./room.ts";

const tokens = z.object({
  input_tokens: z.number().nullish(),
  output_tokens: z.number().nullish(),
  total_tokens: z.number().nullish(),
});
const schema = z.object({
  incomplete: z.object({ reason: z.string().nullish() }).nullish(),
  outcome: z.object({ status: z.string(), reason: z.string().nullish() }).nullish(),
  error: z.string().nullish(),
  final_text: z.string().nullish(),
  usage: tokens
    .extend({ turn: tokens.extend({ cached_input_tokens: z.number().nullish() }).nullish() })
    .nullish(),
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
function unavailable(code: number, diagnostic: string, retryAfterMs?: number) {
  if (code === 127 || code === 126)
    throw new Misconfiguration("Tirion is missing or not executable. Check PATH.");
  if (code === 75) return true;
  if (/http 40[13]/i.test(diagnostic))
    throw new Misconfiguration("Typist provider denied access. Check the model settings.");
  if (
    /connection (?:lost|refused|reset)|dns error|timed out|http (?:5\d\d|429)|fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(
      diagnostic,
    )
  )
    throw new Outage("Typist provider unavailable", retryAfterMs);
  return /usage[ _-]?limit|rate[ _-]?limit|quota exceeded|too many requests/i.test(diagnostic);
}
export function parseResult(
  code: number,
  stdout: string,
  stderr: string,
  certified = false,
): TypistResult {
  const result = parse(stdout);
  const turn = result?.usage?.turn;
  const legacy = result?.usage ?? result?.cost;
  const spend = turn
    ? tokenSpend({
        input: turn.input_tokens ?? 0,
        cached: turn.cached_input_tokens ?? 0,
        output: turn.output_tokens ?? 0,
      })
    : {
        tokensUsed:
          legacy?.total_tokens ?? (legacy?.input_tokens ?? 0) + (legacy?.output_tokens ?? 0),
      };
  const message =
    result?.error ||
    result?.outcome?.reason ||
    result?.incomplete?.reason ||
    `Typist exited ${code}`;
  // A saved preview gives the crew work to certify even after a timeout.
  // Keep the paid usage and any explanations that made it into the reply.
  const retryAfterMs = result?.retry_after_ms;
  if (!certified && unavailable(code, `${message} ${stderr}`, retryAfterMs)) {
    return retryAfterMs === undefined
      ? { kind: "unavailable", ...spend }
      : { kind: "unavailable", ...spend, retryAfterMs };
  }
  const complete =
    code === 0 && ["complete", "completed", "success"].includes(result?.outcome?.status ?? "");
  const anyReasons = Object.fromEntries(
    Array.from(
      (result?.final_text ?? "").matchAll(
        /^ANY ([\p{L}\p{N}_.<>]+\.[\p{L}\p{N}_]+):[ \t]*(\S.*)$/gmu,
      ),
      (m) => [m[1], m[2]?.trim()],
    ),
  );
  const omissions = Object.fromEntries(
    Array.from((result?.final_text ?? "").matchAll(/^OMITTED ([\w.]+): (.+)$/gm), (m) => [
      m[1],
      m[2],
    ]),
  );
  return {
    kind: complete ? "complete" : "incomplete",
    ...spend,
    message: message.slice(0, 500),
    ...(Object.keys(omissions).length ? { omissions } : {}),
    ...(Object.keys(anyReasons).length ? { anyReasons } : {}),
  };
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
export async function stopTypist(
  state: string,
  tree: Worktree,
  stopped?: (path: string) => void,
  journal?: Journal,
) {
  const file = pidFile(state, tree);
  if (!existsSync(file)) return;
  const pid = Number(readFileSync(file, "utf8"));
  async function inspect() {
    const ps = await command(
      "ps",
      ["-ww", "-p", String(pid), "-o", "pgid=", "-o", "command="],
      state,
      processInspectionEnv(),
    );
    if (ps.code !== 0 || !ps.stdout.trim()) return null;
    if (!` ${ps.stdout.trim()} `.includes(` ${tree.path} `)) return false;
    // Omega detaches the command. Never signal a shared group for an old
    // PID file or a non-leader, even if its command line matches.
    return Number(ps.stdout.trim().split(/\s+/, 1)[0]) === pid ? -pid : pid;
  }
  try {
    if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid) return;
    const target = await inspect();
    if (!target) return;
    process.kill(target, "SIGTERM");
    stopped?.(tree.path);
    for (let i = 0; i < 10; i++) {
      await wait(100);
      // A child can ignore TERM even when the group leader has exited.
      process.kill(target, 0);
    }
    const current = await inspect();
    if (current === target || (target < 0 && current === null)) process.kill(target, "SIGKILL");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  } finally {
    await removeTemporary(file, journal);
  }
}
const defaultRoom: RoomOptions = { minPython: "3.7", tests: ["tests"], pythonPath: [] };
export function tirionTypist(
  state: string,
  options: RoomOptions = defaultRoom,
  journal?: Journal,
): CodeTypist {
  return {
    stop: (tree) => stopTypist(state, tree, undefined, journal),
    async run(brief, tree, target) {
      const file = pidFile(state, tree);
      const { hooks, env, home, keepCertified } = await room(state, tree.path, options, target);
      try {
        const result = await superviseTypist(
          state,
          tree,
          brief,
          "/bin/sh",
          [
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
            "40",
            "--timeout",
            "600",
            "--hooks-config",
            hooks,
          ],
          env,
          journal,
        );
        return parseResult(result.exitCode, result.stdout, result.stderr, await keepCertified());
      } catch (error) {
        if (await keepCertified())
          return { kind: "incomplete", message: "Kept certified preview", tokensUsed: 0 };
        throw error;
      } finally {
        await removeTemporary(home, journal);
      }
    },
  };
}

export async function superviseTypist(
  state: string,
  tree: Worktree,
  stdin: string,
  command: string,
  args: string[],
  env: Record<string, string>,
  journal?: Journal,
) {
  const timeoutMs = 600000;
  const profile = createShellSubagentProfile({
    id: "typist",
    name: "Typist",
    command,
    args,
    env,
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
      stdin,
      timeoutMs,
    });
    const { result, error } = await supervisor.wait(job.id);
    if (!result) throw new Error(error ?? "Typist failed to start");
    return result;
  } finally {
    supervisor.dispose();
    // After a normal exit the PID file alone cannot prove ownership of a
    // surviving child. Omega tracks the detached group and its start times.
    await housekeeping("typist-sandbox", () => sandbox.dispose(), journal);
    await stopTypist(state, tree, undefined, journal);
  }
}
