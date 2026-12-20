import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseEnv } from "node:util";
import {
  Misconfiguration,
  prerequisites,
  projectChecks,
  type ShiftConfig,
  type Target,
} from "@night-typist/adapters";
import type { Journal } from "@night-typist/application";
import { nightModel } from "./agents.ts";
import { type retryOutages, ShiftEnded } from "./outages.ts";

async function warnIfBlind(target: Target, checks: ReturnType<typeof prerequisites>) {
  const label = `WARN ${target.name} SonarQube app:`;
  try {
    if (!(await checks.sonarApp(target))) console.log(`${label} no analysis seen yet on GitHub`);
  } catch {
    console.log(`${label} could not check GitHub analysis history`);
  }
}

function needBase(): never {
  throw new Misconfiguration("Missing base commit.");
}

function warnAboutTokenFile(root: string) {
  const file = join(root, ".env");
  try {
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return;
    const stored = parseEnv(readFileSync(file, "utf8")).GITHUB_TOKEN;
    if (stored && stored === process.env.GITHUB_TOKEN)
      console.log(
        'WARN GITHUB_TOKEN is in .env where the Typist could read it. Move it to Keychain, then remove it from .env: security add-generic-password -U -s night-typist-forks -a "$USER" -w',
      );
  } catch {
    // An unreadable .env is not a prerequisite. Never log its contents or a parse error.
  }
}

type Timing = {
  crewRoot?: string;
  journal?: Journal;
  deadline?: number;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
};

function baseProbe(sha: string, sonar: ReturnType<typeof projectChecks>, timing: Timing) {
  if (!sha) return needBase;
  const {
    deadline = Infinity,
    signal,
    sleep = (ms: number) => wait(ms, undefined, { signal }),
  } = timing;
  // Retrying a service outage must not restart the analysis grace period.
  const until = Math.min(deadline, Date.now() + 180000);
  return async () => {
    // Only a successful but stale response is advisory, never an outage.
    do {
      signal?.throwIfAborted();
      if (Date.now() >= deadline) throw new ShiftEnded("shift_end");
      if (await sonar.analysed(sha)) return sha;
      const remaining = until - Date.now();
      if (remaining > 0) await sleep(Math.min(5000, remaining));
    } while (Date.now() < until);
    if (Date.now() >= deadline) throw new ShiftEnded("shift_end");
    return {
      warning: `Base ${sha} not analysed after 3 minutes; comparing issues with the latest analysis.`,
    };
  };
}

export async function doctor(
  config: ShiftConfig,
  root: string,
  system: Timing & { platform?: string; freeBytes?: number } = {},
  retry?: ReturnType<typeof retryOutages>,
) {
  const checks = prerequisites(root, nightModel.slice("ollama:".length), system);
  const failed = new Map<string, string>();
  const failures: string[] = [];
  async function check(
    label: string,
    probe: () => string | Promise<string | { warning: string }>,
    target?: string,
  ) {
    const name = target ? `${target} ${label}` : label;
    try {
      const detail = retry ? await retry(name, () => Promise.resolve(probe())) : await probe();
      if (typeof detail !== "string") {
        console.log(`WARN ${name}: ${detail.warning}`);
        return "";
      }
      console.log(`OK ${name}: ${detail.replaceAll(/[\r\n]/g, " ")}`);
      return detail;
    } catch (error) {
      if (error instanceof ShiftEnded || (error instanceof Error && error.name === "AbortError"))
        throw error;
      const message =
        `${label}: ${error instanceof Error ? error.message : "Check failed"}`.replaceAll(
          /[\r\n]/g,
          " ",
        );
      console.log(`FAIL ${target ?? ""} ${message}`);
      if (target) failed.set(target, [failed.get(target), message].filter(Boolean).join("; "));
      else if (retry) throw new Misconfiguration(message);
      else failures.push(message);
      return "";
    }
  }
  warnAboutTokenFile(system.crewRoot ?? root);
  await check("GitHub token", checks.token);
  await check("Ollama", checks.ollama);
  await check("Tirion version", checks.tirion);
  await check("Free disk", checks.disk);
  await check("Mains power", checks.power);
  for (const t of config.targets) {
    if ("error" in t) {
      await check(
        "configuration",
        () => {
          throw new Misconfiguration(t.error);
        },
        t.name,
      );
      continue;
    }
    const sonar = projectChecks(t);
    await check("fork rights", () => checks.rights(t), t.name);
    const sha = await check(`base ${t.base}`, () => checks.base(t), t.name);
    await check("SonarQube project", sonar.project, t.name);
    await check("quality profile", sonar.profile, t.name);
    if (sha) {
      await check("base protection", () => checks.protection(t), t.name);
      await warnIfBlind(t, checks);
    }
    await check("base analysed", baseProbe(sha, sonar, system), t.name);
    await check("Witness", sha ? () => checks.witness(t, sha) : needBase, t.name);
  }
  return { fatal: failures.length > 0, failures, failed };
}
export async function preflight(
  config: ShiftConfig,
  root: string,
  retry: ReturnType<typeof retryOutages>,
  timing: Timing = {},
): Promise<ShiftConfig> {
  const { failures, failed } = await doctor(config, root, timing, retry);
  if (failures.length) throw new Misconfiguration(failures.join("; "));
  return {
    ...config,
    targets: config.targets.map((t) => {
      const error = failed.get(t.name);
      return error ? { name: t.name, error } : t;
    }),
  };
}
