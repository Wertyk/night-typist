import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it, onTestFinished } from "vitest";

function fakeSecurity(dir: string, answer = "exit 44") {
  writeFileSync(
    join(dir, "security"),
    `#!/bin/bash
[[ -z "$GITHUB_TOKEN" ]] || exit 3
echo "$*" >> lookups
echo 'private diagnostic' >&2
${answer}`,
    { mode: 0o755 },
  );
}

it.each([0, 1, 2])("does not restart a deliberate exit %i", (status) => {
  const dir = mkdtempSync(join(tmpdir(), "stop-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  fakeSecurity(dir);
  writeFileSync(join(dir, "node"), `#!/bin/bash\necho once >> starts\nexit ${status}`, {
    mode: 0o755,
  });
  for (const tool of ["caffeinate", "sleep"])
    writeFileSync(join(dir, tool), "#!/bin/bash\nexit 0", { mode: 0o755 });
  const result = spawnSync("/bin/bash", [resolve("bin/shift.sh"), "config"], {
    cwd: dir,
    env: { PATH: `${dir}:/bin:/usr/bin` },
  });
  expect(result.status).toBe(status);
  expect(readFileSync(join(dir, "starts"), "utf8")).toBe("once\n");
});
it.each([
  { token: "provided", security: "echo from-keychain", expected: "provided" },
  { token: "", security: "echo from-keychain", expected: "from-keychain" },
  { token: "", security: "echo partial-secret; exit 44", expected: "from-file" },
  { token: "", security: "exit 0", expected: "from-file" },
])(
  "resumes by id, preferring environment, then keychain, then .env ($expected)",
  ({ token, security, expected }) => {
    const dir = mkdtempSync(join(tmpdir(), "continue-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    fakeSecurity(dir, security);
    writeFileSync(join(dir, ".env"), `OTHER=$(exit 42)\nexport GITHUB_TOKEN="from-file"\n`);
    writeFileSync(
      join(dir, "node"),
      `#!/bin/bash\n[[ "$GITHUB_TOKEN" = "${expected}" ]] || exit 2\necho "$*"`,
      { mode: 0o755 },
    );
    writeFileSync(join(dir, "caffeinate"), '#!/bin/bash\n[[ -z "$GITHUB_TOKEN" ]] || echo leaked', {
      mode: 0o755,
    });
    const result = spawnSync("/bin/bash", [resolve("bin/shift.sh"), "settings", "yesterday"], {
      cwd: dir,
      env: { PATH: `${dir}:/bin:/usr/bin`, ...(token ? { GITHUB_TOKEN: token } : {}) },
      encoding: "utf8",
    });
    const lookups = join(dir, "lookups");
    if (token) expect(existsSync(lookups)).toBe(false);
    else
      expect(readFileSync(lookups, "utf8")).toBe(
        "find-generic-password -s night-typist-forks -w\n",
      );
    expect(result.status).toBe(0);
    expect(result.stderr).not.toMatch(
      /provided|from-file|from-keychain|partial-secret|private diagnostic/,
    );
    if (expected === "from-file") expect(result.stderr).toMatch(/warn.*\.env.*Typist.*read/i);
    else expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe(
      "apps/night-shift/src/cli.ts start --config settings --shift yesterday",
    );
  },
);
it("keeps one shift id and logs crashes including the final one after fifty restarts", () => {
  const dir = mkdtempSync(join(tmpdir(), "restart-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const stub = (name: string, script: string) =>
    writeFileSync(join(dir, name), `#!/bin/bash\n${script}\n`, { mode: 0o755 });
  fakeSecurity(dir);
  stub("date", "echo 2026-01-01");
  stub("node", 'test -n "$GITHUB_TOKEN" || exit 4; echo "$*" >> starts; exit 137');
  stub("caffeinate", 'echo "$*" >> awake');
  stub("sleep", 'if [[ -n "$GITHUB_TOKEN" ]]; then exit 3; fi; echo "$1" >> pauses');
  const result = spawnSync("/bin/bash", [resolve("bin/shift.sh"), "shift config.json"], {
    cwd: dir,
    env: { PATH: `${dir}:/bin:/usr/bin`, GITHUB_TOKEN: "not-for-helpers" },
  });
  expect(result.status).toBe(137);
  const lines = (name: string) => readFileSync(join(dir, name), "utf8").trim().split("\n");
  expect(lines("starts")).toHaveLength(51);
  expect(new Set(lines("starts"))).toEqual(
    new Set(["apps/night-shift/src/cli.ts start --config shift config.json --shift 2026-01-01"]),
  );
  expect(lines("awake")[0]).toContain("-dimsu");
  expect(lines("pauses")).toEqual(Array(50).fill("5"));
  expect(lines("runs/2026-01-01/crashes.log")).toEqual(Array(51).fill("2026-01-01 exit 137"));
}, 15000);
