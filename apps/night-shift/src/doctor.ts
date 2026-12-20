import {
  Misconfiguration,
  prerequisites,
  projectChecks,
  type ShiftConfig,
} from "@night-typist/adapters";
import { nightModel } from "./agents.ts";
import { type retryOutages, ShiftEnded } from "./outages.ts";

export async function doctor(
  config: ShiftConfig,
  root: string,
  system: { platform?: string; freeBytes?: number } = {},
  retry?: ReturnType<typeof retryOutages>,
) {
  const checks = prerequisites(root, nightModel.slice("ollama:".length), system);
  const failed = new Map<string, string>();
  const failures: string[] = [];
  async function check(label: string, probe: () => Promise<string>, target?: string) {
    const name = target ? `${target} ${label}` : label;
    try {
      const detail = retry ? await retry(name, probe) : await probe();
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
  await check("GitHub token", checks.token);
  await check("Ollama", checks.ollama);
  await check("Tirion version", checks.tirion);
  await check("Free disk", checks.disk);
  await check("Mains power", checks.power);
  for (const t of config.targets) {
    if ("error" in t) {
      await check(
        "configuration",
        async () => {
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
    const needBase = async () => {
      throw new Misconfiguration("Missing base commit.");
    };
    await check("base analysed", sha ? () => sonar.analysed(sha) : needBase, t.name);
    await check("Witness", sha ? () => checks.witness(t, sha) : needBase, t.name);
  }
  return { fatal: failures.length > 0, failures, failed };
}
export async function preflight(
  config: ShiftConfig,
  root: string,
  retry: ReturnType<typeof retryOutages>,
): Promise<ShiftConfig> {
  const { failures, failed } = await doctor(config, root, {}, retry);
  if (failures.length) throw new Misconfiguration(failures.join("; "));
  return {
    ...config,
    targets: config.targets.map((t) => {
      const error = failed.get(t.name);
      return error ? { name: t.name, error } : t;
    }),
  };
}
