import { execFileSync, spawn, spawnSync } from "node:child_process";
import { hash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";

const supervisor = resolve("bin/shift.sh");
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "supervisor-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const stub = (name: string, script: string) =>
    writeFileSync(join(dir, name), `#!/bin/bash\n${script}\n`, { mode: 0o755 });
  stub("security", "touch lookups; exit 44");
  // Some ps implementations show only process names once the parent exits.
  // Check the actual arguments before nohup execs the detached supervisor too.
  stub(
    "nohup",
    `[[ -n "$GITHUB_TOKEN" && "$*" != *"$GITHUB_TOKEN"* ]] || exit 2
[[ ! -t 0 && ! -t 1 && ! -t 2 ]] || exit 2
exec /usr/bin/nohup "$@"`,
  );
  for (const helper of ["caffeinate", "sleep"])
    stub(helper, 'if [[ -n "$GITHUB_TOKEN" ]]; then touch leaked; fi');
  return { dir, stub, PATH: `${dir}:${process.env.PATH}` };
}

// Give the launcher a real controlling terminal, or explicitly remove it even if Vitest has one.
// The reply comes over stdin, never via argv, the environment or a script file.
const terminal = `
import errno, os, pty, sys, termios, time
if sys.argv[1] in ("pipe", "missing"):
    os.setsid()
    os.execv("/bin/bash", ["bash", *sys.argv[2:]])
pid, fd = pty.fork()
if pid == 0:
    if sys.argv[1] == "redirected":
        os.dup2(os.open(os.devnull, os.O_RDONLY), 0)
    os.execv("/bin/bash", ["bash", *sys.argv[2:]])
reply = sys.stdin.buffer.readline()
output = b""
while True:
    try:
        data = os.read(fd, 4096)
    except OSError as error:
        if error.errno != errno.EIO:
            raise
        break
    if not data:
        break
    output += data
    if reply and b"GITHUB_TOKEN:" in output:
        while termios.tcgetattr(fd)[3] & termios.ECHO:
            time.sleep(0.005)
        os.write(fd, reply)
        reply = None
sys.stdout.buffer.write(output)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`;

function launch(
  source: "env" | "pipe" | "prompt" | "redirected" | "empty" | "missing",
  detach = false,
) {
  const { dir, PATH } = fixture();
  const token = randomUUID();
  const stored = source === "pipe" ? token : "unused-file-value";
  const dotenv = `OTHER=$(touch executed)\nexport GITHUB_TOKEN="${stored}" # fork\n`;
  if (source !== "missing") writeFileSync(join(dir, ".env"), dotenv);
  // Only the fingerprint is embedded in the stand-in CLI. Check it on every restart.
  writeFileSync(
    join(dir, "node"),
    `#!${process.execPath}
const token = process.env.GITHUB_TOKEN ?? "";
if (process.getBuiltinModule("crypto").hash("sha256", token) !== "${hash("sha256", token)}") process.exit(2);
if (process.argv.some(arg => arg.includes(token))) process.exit(2);
console.log(process.argv.slice(2).join(" "));
if (${detach}) {
  if (!process.getBuiltinModule("fs").existsSync("runs/yesterday/crashes.log")) process.exit(137);
  process.on("SIGTERM", () => { console.error("stopped"); process.exit(0); });
  setTimeout(() => process.exit(2), 5000);
  console.error("ready", process.ppid, process.pid);
}`,
    { mode: 0o755 },
  );
  const args = [supervisor, ...(detach ? ["--detach"] : []), "shift config.json", "yesterday"];
  const result = spawnSync("python3", ["-IB", "-c", terminal, source, ...args], {
    cwd: dir,
    env: { PATH, ...(source === "env" ? { GITHUB_TOKEN: token } : {}) },
    input: `${source === "prompt" || source === "redirected" ? token : ""}\n`,
    encoding: "utf8",
    timeout: 3000,
  });
  const output = result.stdout + result.stderr;
  expect(output.includes(token)).toBe(false);
  expect(output).not.toContain("unused-file-value");
  expect(result.error).toBeUndefined();
  const checkFiles = () => {
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = join(entry.parentPath, entry.name);
      if (path === join(dir, ".env") && source !== "missing") {
        expect(readFileSync(path, "utf8") === dotenv).toBe(true);
      } else {
        expect(readFileSync(path).includes(token)).toBe(false);
      }
    }
    for (const file of ["lookups", "executed", "leaked"])
      expect(existsSync(join(dir, file))).toBe(false);
  };
  return { dir, token, output, status: result.status, checkFiles };
}

it.each([0, 1, 2])("does not restart a deliberate exit %i", (status) => {
  const { dir, stub, PATH } = fixture();
  stub("node", `echo once >> starts\nexit ${status}`);
  const result = spawnSync("/bin/bash", [supervisor, "config"], {
    cwd: dir,
    env: { PATH, GITHUB_TOKEN: randomUUID() },
  });
  expect(result.status).toBe(status);
  expect(readFileSync(join(dir, "starts"), "utf8")).toBe("once\n");
});
const start = "apps/night-shift/src/cli.ts start --config shift config.json --shift yesterday";
it.each(["env", "prompt", "redirected", "pipe"] as const)(
  "prefers environment, then terminal, then .env: %s",
  (source) => {
    const f = launch(source);
    expect(f.status).toBe(0);
    expect(f.output).toContain(start);
    expect(f.output.includes("GITHUB_TOKEN:")).toBe(source === "prompt" || source === "redirected");
    if (source === "pipe") expect(f.output).toMatch(/warn.*\.env.*Typist.*read/i);
    else expect(f.output).not.toContain(".env");
    f.checkFiles();
  },
);
it("does not fall back to .env on an empty answer", () => {
  const f = launch("empty", true);
  expect(f.status).toBe(2);
  expect(f.output).toContain("GITHUB_TOKEN:");
  expect(f.output).not.toMatch(/\.env|PID/);
  f.checkFiles();
});
it("does not announce a detached shift with no terminal and no token", () => {
  const f = launch("missing", true);
  expect(f.status).toBe(2);
  expect(f.output).toContain("GITHUB_TOKEN is required");
  expect(f.output).not.toContain("PID");
  f.checkFiles();
});
function ps(pids: string, token: string) {
  const args = execFileSync("ps", ["-ww", "-p", pids, "-o", "pid=,pgid=,command="], {
    encoding: "utf8",
  });
  expect(args.includes(token)).toBe(false);
  return args;
}
it("keeps the token out of the full ps arguments of the supervisor and CLI", async () => {
  const { dir, stub, PATH } = fixture();
  const token = randomUUID();
  stub("node", 'unset GITHUB_TOKEN; echo "$$"; /bin/sleep 0.5; exit 0');
  const shift = spawn("/bin/bash", [supervisor, "config"], {
    cwd: dir,
    env: { PATH, GITHUB_TOKEN: token },
  });
  const done = once(shift, "exit");
  const [pid] = await once(shift.stdout, "data");
  const args = ps(`${shift.pid},${String(pid).trim()}`, token);
  expect(args).toContain("shift.sh");
  expect(args).toContain("cli.ts start --config config");
  expect(await done).toEqual([0, null]);
});
it("detaches after one prompt, restarts with the same token and forwards the advertised stop", async () => {
  const f = launch("prompt", true);
  expect(f.status).toBe(0);
  expect(f.output.match(/GITHUB_TOKEN:/g)).toHaveLength(1);
  expect(f.output).toContain("tail -f .local/yesterday.out");
  const log = () => readFileSync(join(f.dir, ".local/yesterday.out"), "utf8");
  await vi.waitFor(() => expect(log().includes("ready")).toBe(true), { timeout: 3000 });
  f.checkFiles();
  const [, pid, child] = /ready (\d+) (\d+)/.exec(log()) ?? [];
  expect(f.output).toContain(`PID ${pid}`);
  expect(f.output).toContain(`kill -TERM ${pid}`);
  expect(log().split(start)).toHaveLength(3);
  const args = ps(`${pid},${child}`, f.token);
  expect(args).toMatch(new RegExp(`^\\s*${pid}\\s+${pid}\\s+.*\\bbash\\b`, "m"));
  expect(args).toMatch(new RegExp(`^\\s*${child}\\s+${pid}\\s+.*\\bnode\\b`, "m"));
  process.kill(Number(pid), "SIGTERM");
  await vi.waitFor(() => expect(log().includes("stopped")).toBe(true));
  f.checkFiles();
});
it("keeps one shift id and logs crashes including the final one after fifty restarts", () => {
  const { dir, stub, PATH } = fixture();
  stub("date", "echo 2026-01-01");
  stub("node", 'test -n "$GITHUB_TOKEN" || exit 4; echo "$*" >> starts; exit 137');
  stub("caffeinate", 'echo "$*" >> awake');
  stub("sleep", 'if [[ -n "$GITHUB_TOKEN" ]]; then exit 3; fi; echo "$1" >> pauses');
  const result = spawnSync("/bin/bash", [supervisor, "shift config.json"], {
    cwd: dir,
    env: { PATH, GITHUB_TOKEN: randomUUID() },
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
