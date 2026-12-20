import { execFile, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const biomeBin = join(repoRoot, "node_modules", ".bin", "biome");

type Probe = {
  readonly what: string;
  readonly source: string;
  readonly expected: RegExp;
};

/** Layers that may not touch Node at all, and may not reach out of their own package. */
const INNER_LAYERS = [
  {
    dir: "packages/domain",
    // Control: clean code in the same style as the probes, which must pass untouched.
    control: "export function double(value: number): number {\n  return value * 2;\n}\n",
  },
  {
    dir: "packages/application",
    control:
      'import type { EffectKeyResult } from "@night-typist/domain";\n\n' +
      "export function unwrap(result: EffectKeyResult): string {\n" +
      "  return result.ok ? result.value : result.error.code;\n" +
      "}\n",
  },
] as const;

const INNER_PROBES: readonly Probe[] = [
  {
    what: "a built-in imported through the node: protocol",
    source: 'import { readFileSync } from "node:fs";\n\nexport const read = readFileSync;\n',
    expected: /noNodejsModules|noRestrictedImports/,
  },
  {
    what: "a built-in imported by its bare name",
    source: 'import { readFileSync } from "fs";\n\nexport const read = readFileSync;\n',
    expected: /noNodejsModules|useNodejsImportProtocol/,
  },
  {
    what: "a relative path into a sibling package",
    source:
      'import type { AdaptersPlaceholder } from "../../adapters/src/index.ts";\n\n' +
      "export type Reached = AdaptersPlaceholder;\n",
    expected: /noRestrictedImports/,
  },
  {
    what: "the process global",
    source: 'export const port = process.env["PORT"];\n',
    expected: /noRestrictedGlobals|noProcessEnv|noProcessGlobal/,
  },
  {
    what: "the Buffer global",
    source: 'export const buf = Buffer.from("night");\n',
    expected: /noRestrictedGlobals/,
  },
  {
    what: "the __dirname global",
    source: "export const here = __dirname;\n",
    expected: /noRestrictedGlobals|noGlobalDirnameFilename/,
  },
  {
    what: "the __filename global",
    source: "export const here = __filename;\n",
    expected: /noRestrictedGlobals|noGlobalDirnameFilename/,
  },
  {
    what: "the global object",
    source: "export const root = global;\n",
    expected: /noRestrictedGlobals/,
  },
];

/** Runtime dependencies each layer may declare. The table in the build brief is the source. */
const ALLOWED_DEPENDENCIES: Record<string, readonly string[]> = {
  "packages/domain": [],
  "packages/application": ["@night-typist/domain"],
  "packages/adapters": [
    "@future-agi/omega-core",
    "zod",
    "@night-typist/application",
    "@night-typist/domain",
  ],
  "apps/night-shift": [
    "@future-agi/omega-core",
    "@night-typist/adapters",
    "@night-typist/application",
    "@night-typist/domain",
  ],
};

async function declaredDependencies(dir: string): Promise<Record<string, string>> {
  const raw = await readFile(join(repoRoot, dir, "package.json"), "utf8");
  const manifest = JSON.parse(raw) as { dependencies?: Record<string, string> };
  return manifest.dependencies ?? {};
}

async function importFrom(cwd: string, specifier: string) {
  const script = `await import(${JSON.stringify(specifier)})`;
  try {
    const { stdout } = await run(process.execPath, ["--input-type=module", "--eval", script], {
      cwd: join(repoRoot, cwd),
    });
    return { ok: true, output: stdout };
  } catch (error) {
    const failed = error as { stderr?: string; stdout?: string };
    return { ok: false, output: `${failed.stderr ?? ""}${failed.stdout ?? ""}` };
  }
}

/**
 * Run the real `pnpm check:biome` entrypoint on a probe file that lives where the layer's
 * source lives, so Biome applies the same overrides product code gets. The probe is always
 * removed, including when the check throws.
 */
async function checkProbe(dir: string, source: string) {
  const probePath = join(repoRoot, dir, "src", `architecture-probe-${randomUUID()}.ts`);
  await writeFile(probePath, source, "utf8");
  try {
    const result = spawnSync(biomeBin, ["check", probePath], { cwd: repoRoot, encoding: "utf8" });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  } finally {
    await rm(probePath, { force: true });
  }
}

describe("layer boundaries", () => {
  it("cannot resolve Omega from inside the domain package", async () => {
    const fromDomain = await importFrom("packages/domain", "@future-agi/omega-core");
    expect(fromDomain.ok).toBe(false);
    expect(fromDomain.output).toContain("ERR_MODULE_NOT_FOUND");

    // The same import must succeed one layer out, or the test above would only prove
    // that the dependency was never installed.
    const fromApp = await importFrom("apps/night-shift", "@future-agi/omega-core");
    expect(fromApp.ok).toBe(true);
  });

  describe.each(INNER_LAYERS)("$dir", ({ dir, control }) => {
    it.each(INNER_PROBES)("rejects $what", async ({ source, expected }) => {
      const result = await checkProbe(dir, source);
      expect(result.output).toMatch(expected);
      expect(result.status).not.toBe(0);
    });

    it("accepts clean code", async () => {
      const result = await checkProbe(dir, control);
      expect(result.status).toBe(0);
      expect(result.output).not.toContain("×");
    });
  });

  it("rejects a relative path from adapters into the app", async () => {
    const result = await checkProbe(
      "packages/adapters",
      'import type { NightShiftPlaceholder } from "../../../apps/night-shift/src/index.ts";\n\n' +
        "export type Reached = NightShiftPlaceholder;\n",
    );
    expect(result.output).toMatch(/noRestrictedImports/);
    expect(result.status).not.toBe(0);
  });

  it.each(Object.entries(ALLOWED_DEPENDENCIES))(
    "%s declares only allowed dependencies",
    async (dir, allowed) => {
      const declared = Object.keys(await declaredDependencies(dir));
      expect(declared.sort()).toEqual([...allowed].sort());
    },
  );
});
