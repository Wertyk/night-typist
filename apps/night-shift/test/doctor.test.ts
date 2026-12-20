import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readShift } from "@night-typist/adapters";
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
  };
  const sha = "a".repeat(40);
  const http = vi.fn(async (url: string, init: RequestInit) => {
    const { pathname: path, searchParams } = new URL(url);
    const headers = new Headers(init.headers);
    expect(headers.has("Authorization")).toBe(url.includes("api.github.com"));
    if (path.endsWith("/api/chat")) {
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: "deepseek-v4.1-flash:cloud",
        stream: false,
        options: { num_predict: expect.any(Number) },
      });
      return Response.json(checks.model ? { message: { content: "ok" } } : {});
    }
    expect(init.method ?? "GET").toBe("GET");
    if (path.endsWith("/user")) return Response.json({ login: "crew" });
    if (path.includes("/git/ref/"))
      return checks.base ? Response.json({ object: { sha } }) : new Response(null, { status: 404 });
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
    if (path.endsWith("project_analyses/search"))
      return Response.json({ analyses: [{ revision: checks.analysed ? sha : "previous" }] });
    throw new Error("unexpected probe");
  });
  vi.stubGlobal("fetch", http);
  vi.stubEnv("PATH", `${root}:/bin:/usr/bin`);
  const trace = join(root, "trace");
  const stub = (name: string, text: string) =>
    writeFileSync(join(root, name), `#!/bin/sh\necho "$*" >> '${trace}'\necho '${text}'`, {
      mode: 0o755,
    });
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
    command,
    http,
    stub,
    lines: () => log.mock.calls.flat().join("\n"),
    path,
    config: readShift(path),
  };
}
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
it("reports every failed probe, including low disk, a stale analysis and battery operation", async () => {
  const f = fixture();
  for (const k of Object.keys(f.checks) as (keyof typeof f.checks)[]) f.checks[k] = false;
  f.checks.base = true;
  f.stub("pmset", "Battery Power");
  f.stub("tirion", "");
  f.stub("uv", "invalid");
  const result = await doctor(f.config, f.root, { platform: "darwin", freeBytes: 0 });
  expect(result.fatal).toBe(true);
  expect(result.failed.has("boltons")).toBe(true);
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
