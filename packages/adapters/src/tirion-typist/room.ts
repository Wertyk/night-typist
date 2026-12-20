import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { git } from "../git-workbench/index.ts";
import { writeJson } from "../journal/index.ts";
import { childEnv, privateTemp, command as run } from "../process.ts";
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
export async function room(state: string, path: string, options: RoomOptions, file?: string) {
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
  const checker = join(root, "bin/check-hints.sh");
  const guard = file ? `[ "$1" = ${quote(file)} ] || exit 2` : "";
  const launcher = `#!/bin/sh
set -eu
export TMPDIR=${quote(tmp)}
${guard}
/bin/sh ${quote(checker)} ${quote(bin)} "$1" ${args.map(quote).join(" ")}
saved=$(mktemp .typist/preview.XXXXXXXX)
cp -p "./$1" "$saved"
mv "$saved" .typist/certified
`;
  writeFileSync(join(dir, "check"), launcher, { mode: 0o700 });
  const home = mkdtempSync(join(state, "home-"));
  return {
    hooks,
    home,
    async keepCertified() {
      const saved = join(dir, "certified");
      if (!file || !existsSync(saved) || !lstatSync(saved).isFile()) return false;
      const target = join(path, file);
      if (
        !target.startsWith(`${path}/`) ||
        realpathSync(dirname(target)) !== realpathSync(path) + dirname(target).slice(path.length)
      )
        throw new Error("Invalid target path");
      // A newer edit may be better, even after a timeout. It still needs its own preview.
      if (existsSync(target) && lstatSync(target).isFile()) {
        if (readFileSync(target).equals(readFileSync(saved))) return true;
        const result = await run(
          "/bin/sh",
          [checker, bin, file, ...args],
          path,
          { HOME: home, TMPDIR: tmp },
          1_800_000,
        );
        if (result.code === 0) return true;
      }
      renameSync(saved, target);
      return true;
    },
    env: {
      ...childEnv(tmp),
      HOME: home,
      TIRION_HOME: home,
      TIRION_SETTINGS_PATH: join(root, "config/typist.toml"),
    },
  };
}
