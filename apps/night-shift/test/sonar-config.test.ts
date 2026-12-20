import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const SOURCES = "packages,apps,witness/src";
const TESTS = "packages,apps,witness/tests";
// The scanner takes plain paths, so test files are carved out of the source tree by pattern
// and handed back to the tests scope by the same patterns.
const TEST_PATTERNS = ["**/test/**", "**/tests/**"];

function parseProperties(text: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    entries.set(trimmed.slice(0, separator).trim(), trimmed.slice(separator + 1).trim());
  }
  return entries;
}

function listed(properties: Map<string, string>, key: string): string[] {
  const value = properties.get(key);
  return value === undefined || value === "" ? [] : value.split(",").map((path) => path.trim());
}

async function testFilesIn(path: string): Promise<string[]> {
  const entries = await readdir(join(repoRoot, path), { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(repoRoot, join(entry.parentPath, entry.name)))
    .filter((file) => file.split("/").some((segment) => segment === "test" || segment === "tests"));
}

const properties = parseProperties(
  await readFile(join(repoRoot, "sonar-project.properties"), "utf8"),
);

describe("sonar-project.properties", () => {
  it("names plain source and test paths, because the scanner expands no wildcards", () => {
    expect(properties.get("sonar.sources")).toBe(SOURCES);
    expect(properties.get("sonar.tests")).toBe(TESTS);

    for (const path of [
      ...listed(properties, "sonar.sources"),
      ...listed(properties, "sonar.tests"),
    ]) {
      expect(path).not.toContain("*");
    }
  });

  it("lists only paths that exist", () => {
    const paths = [...listed(properties, "sonar.sources"), ...listed(properties, "sonar.tests")];
    expect(paths.length).toBeGreaterThan(0);

    for (const path of paths) {
      expect(existsSync(join(repoRoot, path)), `${path} does not exist`).toBe(true);
    }
  });

  it("carves test files out of the sources tree and hands them to the tests scope", () => {
    expect(listed(properties, "sonar.exclusions")).toEqual(TEST_PATTERNS);
    expect(listed(properties, "sonar.test.inclusions")).toEqual(TEST_PATTERNS);
    expect(properties.get("sonar.test.exclusions")).toBeUndefined();
  });

  it("has test files for both patterns to match", async () => {
    const files = [
      ...(await testFilesIn("packages")),
      ...(await testFilesIn("apps")),
      ...(await testFilesIn("witness/tests")),
    ];
    expect(files.length).toBeGreaterThan(0);
    expect(files.some((file) => file.split("/").includes("test"))).toBe(true);
    expect(files.some((file) => file.split("/").includes("tests"))).toBe(true);
  });

  it("reads both coverage reports and targets Python 3.14", () => {
    expect(properties.get("sonar.javascript.lcov.reportPaths")).toBe("coverage/lcov.info");
    expect(properties.get("sonar.python.coverage.reportPaths")).toBe("witness/coverage.xml");
    expect(properties.get("sonar.python.version")).toBe("3.14");
    expect(properties.get("sonar.organization")).toBe("wertyk");
    expect(properties.get("sonar.projectKey")).toBe("Wertyk_night-typist");
  });
});
