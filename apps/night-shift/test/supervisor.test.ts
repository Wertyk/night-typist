import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it, onTestFinished } from "vitest";

it("keeps one shift id and logs crashes including the final one after fifty restarts", () => {
  const dir = mkdtempSync(join(tmpdir(), "restart-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const stub = (name: string, script: string) =>
    writeFileSync(join(dir, name), `#!/bin/bash\n${script}\n`, { mode: 0o755 });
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
