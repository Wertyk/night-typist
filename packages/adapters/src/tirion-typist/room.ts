import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { git } from "../git-workbench/index.ts";
import { writeJson } from "../journal/index.ts";
import { childEnv, privateTemp } from "../process.ts";
import { type PythonOptions, pythonFlags } from "../witness-cli/python.ts";

export const root = resolve(import.meta.dirname, "../../../..");
export type RoomOptions = PythonOptions & {
  witnessProject?: string;
  minPython: string;
  tests: string[];
  pythonPath: string[];
};
function quote(text: string) {
  const escaped = text.replaceAll("'", String.raw`'\''`);
  return `'${escaped}'`;
}
export async function room(state: string, path: string, options: RoomOptions) {
  const hooks = join(state, "deny-hooks.json");
  const command = `/bin/sh ${quote(join(root, "bin/deny-hook.sh"))}`;
  writeJson(hooks, {
    hooks: {
      PermissionRequest: [
        { matcher: "*", hooks: [{ id: "deny-asks", command, onFailure: "block" }] },
      ],
    },
  });
  const exclude = resolve(path, await git(path, "rev-parse", "--git-path", "info/exclude"));
  if (!readFileSync(exclude, "utf8").split("\n").includes("/.typist/"))
    appendFileSync(exclude, "\n/.typist/\n");
  const dir = join(path, ".typist");
  mkdirSync(dir, { mode: 0o700 });
  // The checker runs in the worktree sandbox, sometimes with a clean environment.
  const tmp = privateTemp(path, ".typist");
  const bin = resolve(options.witnessProject ?? "witness", ".venv/bin");
  const args = [
    "--min-python",
    options.minPython,
    ...pythonFlags(options),
    ...options.tests.flatMap((t) => ["--tests", t]),
    ...(options.pythonPath.length === 1 && options.pythonPath[0] === "."
      ? []
      : options.pythonPath.flatMap((p) => ["--python-path", p])),
  ];
  const launcher = `#!/bin/sh\nset -eu\nexport TMPDIR=${quote(tmp)}\nexec /bin/sh ${quote(join(root, "bin/check-hints.sh"))} ${quote(bin)} "$1" ${args.map(quote).join(" ")}\n`;
  writeFileSync(join(dir, "check"), launcher, { mode: 0o700 });
  const home = mkdtempSync(join(state, "home-"));
  return {
    hooks,
    home,
    env: {
      ...childEnv(tmp),
      HOME: home,
      TIRION_HOME: home,
      TIRION_SETTINGS_PATH: join(root, "config/typist.toml"),
    },
  };
}
