import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  git,
  readJournal,
  readJson,
  readShiftState,
  type ShiftConfig,
  type Target,
  witnessCli,
  writeJson,
} from "@night-typist/adapters";
import {
  type JournalEvent,
  type MorningFacts,
  openingCounts,
  type Shift,
} from "@night-typist/application";

type Library = MorningFacts["libraries"][number];
type Opening = ReturnType<typeof openingCounts> & {
  baseSha: string;
  project: string;
  origin: "plan" | "first claim";
};
const validSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
const sidecar = (output: string, name: string) => join(output, `survey-${name}.json`);
function openingBase(dir: string, id: string, events: JournalEvent[]) {
  const plan = existsSync(join(dir, "state.sqlite"))
    ? readShiftState(dir, (get) => get<Shift>(`plan:${id}`))
    : null;
  const baseSha =
    plan?.baseSha ??
    events.find((e) => e.step === "plan_shift" && e.outcome === "planned")?.evidence.baseSha;
  if (baseSha) return { baseSha, origin: "plan" as const };
  // The oldest plans stored only counts. The first claim, not the current
  // checkout or the first batch in plan order, is the earliest recorded base.
  const claim = events.find((e) => e.step === "claim" && e.outcome === "claimed")?.evidence.baseSha;
  return claim ? { baseSha: claim, origin: "first claim" as const } : null;
}
function applyOpening(lib: Library, opening: Opening) {
  lib.before = opening.before;
  lib.after = opening.before + lib.typed + lib.already;
  lib.left = opening.total - lib.after;
  lib.started = true;
  lib.project ??= opening.project;
  lib.reconstructed = { baseSha: opening.baseSha, origin: opening.origin };
}
export function loadOpenings(output: string, facts: MorningFacts) {
  for (const lib of facts.libraries) {
    if (lib.before !== null || !/^[a-zA-Z0-9][\w.-]*$/.test(lib.name)) continue;
    const path = sidecar(output, lib.name);
    if (!existsSync(path)) continue;
    const saved = readJson<Opening>(path);
    if (
      validSha.test(saved.baseSha) &&
      Number.isSafeInteger(saved.before) &&
      Number.isSafeInteger(saved.total) &&
      saved.before >= 0 &&
      saved.total >= saved.before
    )
      applyOpening(lib, saved);
  }
}
async function surveyBase(dir: string, target: Target, sha: string) {
  const clone = [join(dir, "repo"), join(dir, "repo.git")].find((path) => existsSync(path));
  if (!clone || !validSha.test(sha)) return null;
  // Only the disposable checkout is writable. Never refresh the live clone,
  // touch its index, register a worktree there, or fetch missing objects.
  const temp = mkdtempSync(join(dir, "report-"));
  try {
    const repo = join(temp, "repo");
    await git(temp, "clone", "--local", "--shared", "--no-checkout", "--", clone, repo);
    await git(repo, "checkout", "--detach", sha);
    const survey = await witnessCli({ ...target, repo }).survey();
    return survey.sha === sha && survey.files.length ? openingCounts(survey) : null;
  } catch {
    console.warn(`Could not verify the opening survey for ${target.name}. Counts remain unknown.`);
    return null;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
export async function recoverOpenings(
  output: string,
  state: string,
  id: string,
  facts: MorningFacts,
  config: ShiftConfig,
) {
  const { events } = readJournal(output);
  for (const lib of facts.libraries) {
    const target = config.targets.find((t) => t.name === lib.name);
    if (!target || "error" in target) continue;
    lib.project ??= target.project;
    if (lib.before !== null) continue;
    const dir = join(state, target.name);
    const base = openingBase(
      dir,
      id,
      events.filter((e) => e.evidence.target === lib.name),
    );
    if (!base) continue;
    lib.started = true;
    const counts = await surveyBase(dir, target, base.baseSha);
    if (!counts) continue;
    const opening = { ...base, ...counts, project: target.project };
    writeJson(sidecar(output, target.name), opening);
    applyOpening(lib, opening);
  }
}
