import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { command } from "../process.ts";

// The 03 scaffold predates the merge of the verifier. Export only the known
// 02 tree, never the moving tip of a branch, and never write into witness/.
const verifier = "38ae511c8f8f93fe3d2e5f8a4997827a29e5ac0c";
function executable(project: string) {
  const file = join(project, "pyproject.toml");
  return existsSync(file) && /^witness\s*=/m.test(readFileSync(file, "utf8"));
}
export async function prepareWitness(state: string, project: string) {
  if (executable(project)) return project;
  if (project !== "witness") throw new Error(`Missing Witness CLI at ${project}`);
  const dest = join(state, `verifier-${verifier}`);
  if (executable(dest)) return dest;
  const archive = join(state, "verifier.tar"),
    tmp = join(state, "verifier.tmp");
  const root = resolve(import.meta.dirname, "../../../..");
  const exported = await command(
    "git",
    ["archive", `--output=${archive}`, `${verifier}:witness`],
    root,
  );
  if (exported.code)
    throw new Error(
      "Witness CLI missing. Provide witnessProject or fetch the build/02-witness history.",
    );
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp);
  const result = await command("tar", ["-xf", archive, "-C", tmp], state);
  if (result.code || !executable(tmp)) throw new Error("Cannot prepare Witness CLI");
  renameSync(tmp, dest);
  rmSync(archive);
  return dest;
}
