import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Outage, readShift } from "@night-typist/adapters";
import { expect, it, onTestFinished, vi } from "vitest";
import { main } from "../src/cli.ts";
import { doctor, preflight } from "../src/doctor.ts";
import { ShiftEnded } from "../src/outages.ts";

function fixture(profileName = "Sonar way comprehensive") {
  const root = mkdtempSync(join(tmpdir(), "doctor-"));
  onTestFinished(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });
  vi.stubEnv("GITHUB_TOKEN", "sentinel");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const checks = {
    rights: true,
    profile: true,
    analysed: true,
    model: true,
    base: true,
    project: true,
    protection: { strict: true, contexts: ["SonarQube Cloud Code Analysis"] } as {
      strict: boolean;
      contexts?: string[];
      checks?: { context: string }[];
    } | null,
  };
  const sha = "a".repeat(40);
  const analysis = { elapsed: 0, readyAt: 0, offlineUntil: 0, polls: 0 };
  vi.spyOn(Date, "now").mockImplementation(() => analysis.elapsed);
  const sleep = async (ms: number) => {
    analysis.elapsed += ms;
  };
  const history = { seen: "", inspected: [] as string[], denied: false, paged: false };
  const http = vi.fn(async (url: string, init: RequestInit) => {
    const { pathname: path, searchParams } = new URL(url);
    const headers = new Headers(init.headers);
    expect(headers.has("Authorization")).toBe(url.includes("api.github.com"));
    if (path.endsWith("/api/chat")) {
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: "deepseek-v4.1-flash:1214-cloud",
        stream: false,
        options: { num_predict: expect.any(Number) },
      });
      return Response.json(checks.model ? { message: { content: "ok" } } : {});
    }
    expect(init.method ?? "GET").toBe("GET");
    if (path.endsWith("/user")) return Response.json({ login: "crew" });
    if (path.includes("/git/ref/"))
      return checks.base ? Response.json({ object: { sha } }) : new Response(null, { status: 404 });
    if (path.endsWith("/branches/master/protection"))
      return checks.protection
        ? Response.json({ required_status_checks: checks.protection })
        : new Response(null, { status: 404 });
    if (path.endsWith("/commits")) {
      expect(searchParams.get("sha")).toBe("master");
      expect(searchParams.get("per_page")).toBe("5");
      return Response.json(Array.from({ length: 5 }, (_, i) => ({ sha: `base-${i}` })));
    }
    if (path.endsWith("/pulls")) {
      expect(searchParams.get("state")).toBe("all");
      if (history.paged && searchParams.get("page") === "1")
        return Response.json(Array(100).fill({ head: { sha: "base-1" } }));
      return Response.json([{ head: { sha: "base-1" } }, { head: { sha: "pr" } }]);
    }
    if (path.endsWith("/check-runs")) {
      if (history.denied) return new Response(null, { status: 403 });
      const commit = path.split("/").at(-2) ?? "";
      history.inspected.push(commit);
      if (history.paged && commit === "pr" && searchParams.get("page") === "1")
        return Response.json({ check_runs: Array(100).fill({ app: null }) });
      const slug = history.seen === commit ? "sonarqubecloud" : "github-actions";
      return Response.json({ check_runs: [{ name: "sonarqubecloud", app: { slug } }] });
    }
    if (path.includes("/repos/"))
      return Response.json({
        permissions: { push: checks.rights, pull: true },
        allow_squash_merge: true,
      });
    if (path.endsWith("components/show")) {
      expect(searchParams.get("component")).toBe("Wertyk_boltons");
      return Response.json({
        component: { key: checks.project ? "Wertyk_boltons" : "other", organization: "night-crew" },
      });
    }
    if (path.endsWith("qualityprofiles/search")) {
      if (searchParams.get("organization") !== "night-crew")
        return new Response(null, { status: 400 });
      expect(searchParams.get("project")).toBe("Wertyk_boltons");
      expect(searchParams.get("language")).toBe("py");
      return Response.json({
        profiles: checks.profile
          ? [{ language: "py", name: profileName, activeRuleCount: 100 }]
          : [],
      });
    }
    if (path.endsWith("project_analyses/search")) {
      expect(searchParams.get("branch")).toBe("master");
      expect(searchParams.get("ps")).toBe("1");
      if (!checks.analysed) return new Response(null, { status: 403 });
      analysis.polls++;
      if (analysis.elapsed < analysis.offlineUntil) return new Response(null, { status: 503 });
      const revision = analysis.elapsed >= analysis.readyAt ? sha : "previous";
      return Response.json({ analyses: [{ revision }] });
    }
    throw new Error("unexpected probe");
  });
  vi.stubGlobal("fetch", http);
  vi.stubEnv("PATH", `${root}:/bin:/usr/bin`);
  const trace = join(root, "trace");
  const stub = (name: string, text: string) =>
    writeFileSync(join(root, name), `#!/bin/sh\necho "$*" >> '${trace}'\necho '${text}'`, {
      mode: 0o755,
    });
  stub("security", "unexpected lookup");
  stub("git", sha);
  stub("tirion", "tirion 1.0");
  stub("pmset", "AC Power");
  stub(
    "uv",
    JSON.stringify({
      schema_version: 1,
      sha,
      files: [{ path: "x", content_hash: "hash", reads_annotations: false, functions: [] }],
    }),
  );
  const command = () => readFileSync(trace, "utf8");
  const path = resolve("shifts/boltons.json");
  return {
    root,
    checks,
    analysis,
    sleep,
    history,
    command,
    http,
    stub,
    lines: () => log.mock.calls.flat().join("\n"),
    path,
    config: readShift(path),
  };
}
it.each(["sentinel", "another-token"])(
  "warns about a token in .env even if the environment overrides it (%#)",
  async (stored) => {
    const f = fixture();
    writeFileSync(join(f.root, ".env"), `OTHER=$(exit 42)\nexport GITHUB_TOKEN="${stored}" # fork`);
    expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
    const warning = f
      .lines()
      .split("\n")
      .find((line) => /WARN.*\.env/.test(line));
    expect(warning).toMatch(/Typist.*read/i);
    expect(warning).toMatch(/bin\/shift\.sh --detach .*paste.*delete.*\.env/i);
    expect(f.lines()).not.toMatch(/sentinel|another-token|keychain|security add/i);
  },
);
it("checks the crew folder, not the preflight scratch directory, for the token", async () => {
  const f = fixture();
  const crewRoot = mkdtempSync(join(f.root, "crew-"));
  writeFileSync(join(crewRoot, ".env"), "GITHUB_TOKEN=sentinel\n");
  await preflight(f.config, f.root, async (_key, probe) => probe(), { crewRoot });
  expect(f.lines()).toContain("bin/shift.sh --detach");
  expect(f.command()).not.toContain("sentinel");
});
it("ignores unrelated, commented and empty assignments", async () => {
  const f = fixture();
  writeFileSync(join(f.root, ".env"), "# GITHUB_TOKEN=sentinel\nOTHER=sentinel\nGITHUB_TOKEN=");
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  expect(f.lines()).not.toMatch(/sentinel|WARN.*\.env/);
});
it("doctor checks the pinned base, permissions, profile and local prerequisites without writes to the fork", async () => {
  const f = fixture();
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  const lines = f.lines();
  for (const term of [
    "token",
    "rights",
    "master",
    "Wertyk_boltons",
    "OK boltons quality profile: Sonar way comprehensive",
    "analysed",
    "Ollama",
    "tirion 1.0",
    "Witness",
    "disk",
    "power",
  ])
    expect(lines).toContain(term);
  expect(lines).not.toContain("sentinel");
  expect(f.http.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
  expect(f.http.mock.calls.filter(([url]) => url.includes("components/show"))).toHaveLength(1);
  expect(f.command()).toContain("survey");
  expect(f.command()).not.toContain("push");
});
it.each([
  null,
  { strict: false, contexts: ["SonarQube Cloud Code Analysis"] },
  { strict: true, contexts: ["build"] },
])("warns about base protection %j without blocking", async (protection) => {
  const f = fixture();
  f.checks.protection = protection;
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  expect(f.lines()).toMatch(/WARN boltons .*protection.*up to date.*SonarQube/);
});
it("recognizes a strict required SonarQube check", async () => {
  const f = fixture();
  f.checks.protection = { strict: true, checks: [{ context: "SonarQube Cloud Code Analysis" }] };
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  expect(f.lines()).toMatch(/OK boltons .*protection/);
});
it("warns once without failing preflight when no GitHub check belongs to the SonarQube app", async () => {
  const f = fixture();
  expect(await preflight(f.config, f.root, async (_key, probe) => probe())).toEqual(f.config);
  expect(f.history.inspected).toEqual(["base-0", "base-1", "base-2", "base-3", "base-4", "pr"]);
  expect(
    f
      .lines()
      .split("\n")
      .filter((line) => line.startsWith("WARN")),
  ).toEqual(["WARN boltons SonarQube app: no analysis seen yet on GitHub"]);
});
it.each(["base-4", "pr"])("accepts a sonarqubecloud check run on %s", async (commit) => {
  const f = fixture();
  f.history.seen = commit;
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  expect(f.history.inspected).toContain(commit);
  expect(f.lines()).not.toContain("WARN");
});
it("finds the app on later pages of pull requests and check runs", async () => {
  const f = fixture();
  f.history.paged = true;
  f.history.seen = "pr";
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  expect(f.history.inspected.slice(-2)).toEqual(["pr", "pr"]);
  expect(f.lines()).not.toContain("WARN");
});
it("keeps a denied check-run lookup advisory, distinct from an empty history", async () => {
  const f = fixture();
  f.history.denied = true;
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(0);
  expect(f.lines()).toContain("WARN boltons SonarQube app: ");
  expect(f.lines()).not.toContain("no analysis seen");
});
it.each(["Sonar way core", "Sonar way comprehensive copy"])(
  "fails on %s and names the required Python profile",
  async (name) => {
    const f = fixture(name);
    expect(await main(["doctor", "--config", f.path], f.root)).toBe(2);
    expect(f.lines()).toMatch(/FAIL boltons quality profile: .*Sonar way comprehensive/);
  },
);
it("preflights once and excludes only targets whose checks failed without editing the original config", async () => {
  const f = fixture();
  f.config.targets.push({ name: "broken", error: "Missing fork" });
  const pass = await preflight(f.config, f.root, async (_key, probe) => probe());
  expect(pass.targets[0]).toMatchObject({ name: "boltons", base: "master" });
  expect(pass.targets[1]).toMatchObject({
    name: "broken",
    error: expect.stringContaining("Missing fork"),
  });
  f.checks.rights = false;
  const denied = await preflight(f.config, f.root, async (_key, probe) => probe());
  expect(denied.targets[0]).toMatchObject({ error: expect.stringContaining("push access") });
  expect(f.config.targets[0]).not.toHaveProperty("error");
  f.checks.model = false;
  await expect(preflight(f.config, f.root, async (_key, probe) => probe())).rejects.toThrow(
    "Ollama",
  );
  await expect(
    preflight(f.config, f.root, async () => {
      throw new ShiftEnded();
    }),
  ).rejects.toThrow(ShiftEnded);
});
it("does not wait for target services after a fatal prerequisite fails at start", async () => {
  const f = fixture();
  f.checks.model = false;
  await expect(preflight(f.config, f.root, async (_key, probe) => probe())).rejects.toThrow(
    "Ollama",
  );
  expect(f.http.mock.calls.filter(([url]) => url.includes("/repos/"))).toHaveLength(0);
});
it("waits for the new base after a merge and stops polling as soon as it is analysed", async () => {
  const f = fixture();
  f.history.seen = "pr";
  f.analysis.readyAt = 60000;
  const result = await doctor(f.config, f.root, { sleep: f.sleep });
  expect(result.failed.size).toBe(0);
  expect(f.analysis.polls).toBeGreaterThan(1);
  expect(f.analysis.elapsed).toBe(60000);
  expect(f.lines()).toContain(`OK boltons base analysed: ${"a".repeat(40)}`);
  expect(f.lines()).not.toContain("WARN");
});
it("warns after three minutes and keeps the library in the start queue with the latest analysis", async () => {
  const f = fixture();
  f.analysis.readyAt = Infinity;
  const checked = await preflight(f.config, f.root, async (_key, probe) => probe(), {
    sleep: f.sleep,
  });
  expect(checked).toEqual(f.config);
  expect(f.analysis.elapsed).toBe(180000);
  expect(f.analysis.polls).toBeGreaterThan(1);
  expect(f.lines()).toMatch(/WARN boltons base analysed: .*latest analysis/i);
  expect(f.lines()).not.toMatch(/(OK|FAIL) boltons base analysed/);
  expect(f.lines()).toContain("OK boltons Witness");
});
it("requires a real analysis response after a service outage outlasts the grace period", async () => {
  const f = fixture();
  f.analysis.offlineUntil = 200000;
  const checked = await preflight(
    f.config,
    f.root,
    async (_key, probe) => {
      try {
        return await probe();
      } catch (error) {
        if (!(error instanceof Outage)) throw error;
        await f.sleep(f.analysis.offlineUntil);
        return probe();
      }
    },
    { sleep: f.sleep },
  );
  expect(checked).toEqual(f.config);
  expect(f.analysis.polls).toBe(2);
  expect(f.lines()).toContain("OK boltons base analysed");
});
it("stops the analysis wait at the shift deadline rather than skipping the target", async () => {
  const f = fixture();
  f.analysis.readyAt = Infinity;
  await expect(
    preflight(f.config, f.root, async (_key, probe) => probe(), {
      sleep: f.sleep,
      deadline: 2300,
    }),
  ).rejects.toThrow(ShiftEnded);
  expect(f.analysis.elapsed).toBe(2300);
});
it("reports every failed probe, including low disk, a denied analysis and battery operation", async () => {
  const f = fixture();
  for (const k of Object.keys(f.checks) as (keyof typeof f.checks)[]) {
    if (k !== "protection") f.checks[k] = false;
  }
  f.checks.base = true;
  f.stub("pmset", "Battery Power");
  f.stub("tirion", "");
  f.stub("uv", "invalid");
  const result = await doctor(f.config, f.root, { platform: "darwin", freeBytes: 0 });
  expect(result.fatal).toBe(true);
  expect(result.failed.has("boltons")).toBe(true);
  expect(result.failed.get("boltons")).toContain("base analysed: SonarQube: HTTP 403");
  expect(f.lines().match(/FAIL/g)?.length).toBeGreaterThanOrEqual(9);
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(2);
});
it("keeps target failures separate from shared failures, and detects a missing base", async () => {
  const f = fixture();
  f.checks.base = false;
  const result = await doctor(f.config, f.root, { platform: "linux", freeBytes: 1e11 });
  expect(result.fatal).toBe(false);
  expect(result.failed.get("boltons")).toContain("base");
  vi.stubEnv("GITHUB_TOKEN", undefined);
  expect(await main(["doctor", "--config", f.path], f.root)).toBe(2);
});
