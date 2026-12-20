import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readJson, readTarget, sqliteState, WitnessError, writeJson } from "@night-typist/adapters";
import { planShift } from "@night-typist/application";
import { expect, it, onTestFinished, vi } from "vitest";
import { type Active, actions, load, unwrap } from "../src/actions.ts";
import * as agents from "../src/agents.ts";
import { createCrew } from "../src/crew.ts";
import { workflowRun } from "../src/workflow.ts";

async function setup() {
  const state = mkdtempSync(join(tmpdir(), "omega-"));
  const store = sqliteState(state);
  onTestFinished(() => {
    vi.restoreAllMocks();
    store.close();
    rmSync(state, { recursive: true, force: true });
  });
  const control = new AbortController();
  const c = await createCrew(
    {
      state,
      output: join(state, "out"),
      config: readTarget(resolve("shifts/boltons.json")),
      id: "night",
      hours: 1,
      limit: 10,
      signal: control.signal,
      local: true,
    },
    store,
  );
  unwrap(await planShift(c, { shiftId: c.id, maxFunctions: 5 }));
  const first = (await c.store.list())[0];
  if (!first) throw new Error("no plan");
  const active: Active = { batchId: first.batchId, attempt: 1, id: "batch" };
  const checkpoint = join(state, "checkpoint.json");
  const batch = () => load(c, active.batchId);
  return { c, active, control, checkpoint, batch };
}

it("creates the live services without enabling local crash hooks or reusing a recording's shift id", async () => {
  const { c } = await setup();
  vi.stubEnv("GITHUB_TOKEN", "sentinel");
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const live = { ...c, local: false };
  await expect(createCrew(live, c.store)).rejects.toThrow("configuration changed");
  const state = join(c.state, "live");
  mkdirSync(state);
  mkdirSync(join(state, "repo"));
  const store = sqliteState(state);
  onTestFinished(() => store.close());
  writeFileSync(join(state, "pyproject.toml"), '[project.scripts]\nwitness = "witness.cli:main"\n');
  const services = await createCrew(
    { ...live, state, config: { ...c.config, witnessProject: state } },
    store,
  );
  expect(services.surveyor).toBe(services.witness);
  expect(agents.provider(false).id).toBe("ollama:deepseek-v4.1-flash:cloud");
  expect(() => agents.dispatch([], agents.provider(true))).toThrow("No offered batches");
});
it.each(["publish", "await_gate"] as const)(
  "does not request a gate after a terminal PR during %s",
  async (step) => {
    const { c, active, batch } = await setup();
    const op = actions(c, active);
    await expect(load(c, "unknown")).rejects.toThrow("Unknown batch");
    await expect(op.judge()).rejects.toThrow("Step not due");
    await op.claim();
    await expect(op.review()).rejects.toThrow("without reasons");
    await op.annotate();
    await op.certify();
    await op.judge();
    if (step === "await_gate") await op.publish();
    const attempt = (await batch()).attempts[0];
    if (!attempt?.headSha) throw new Error("Missing commit");
    vi.spyOn(c.forge, "findPullRequest").mockResolvedValue({
      state: "closed",
      number: 1,
      url: "pr/1",
      baseSha: attempt.baseSha,
      headSha: attempt.headSha,
    });
    const gate = vi.spyOn(c.qualityGate, "gate");
    expect(await op[step]()).toBe("record");
    expect(await batch()).toMatchObject({ state: "parked", note: "pull_request_closed" });
    expect(gate).not.toHaveBeenCalled();
  },
  15000,
);
it("recovers an unavailable receipt without spending another attempt or repeating the first run", async () => {
  const { c, active, batch } = await setup();
  const op = actions(c, active);
  await op.claim();
  const run = vi
    .spyOn(c.typist, "run")
    .mockResolvedValueOnce({ kind: "unavailable", tokensUsed: 1 });
  const pause = vi.spyOn(c.journal, "append");
  pause.mockImplementationOnce(async () => {
    throw new Error("power loss");
  });
  await expect(op.annotate()).rejects.toThrow("power loss");
  pause.mockRestore();
  expect(await op.annotate()).toBe("certify");
  expect(run).toHaveBeenCalledTimes(2);
  expect((await batch()).attempts).toMatchObject([{ number: 1, tokensUsed: 11 }]);
  vi.spyOn(c.witness, "certify").mockRejectedValueOnce(new Error("unrelated"));
  await expect(op.certify()).rejects.toThrow("unrelated");
}, 15000);
it("reconciles file service counts from Git if the process died between the two writes", async () => {
  const { c, active, batch } = await setup();
  const op = actions(c, active);
  await op.claim();
  await op.annotate();
  await op.certify();
  await op.publish();
  const { pullRequest: pr } = await batch();
  if (!pr) throw new Error("Missing PR");
  const file = join(c.state, "effects.json");
  const name = `nt/${active.batchId}`;
  const effects = readJson<Record<string, unknown>>(file);
  writeJson(file, { ...effects, pushes: [], pending: { name, headSha: pr.headSha } });
  const restored = await createCrew(c, c.store);
  await restored.forge.findBranch(name);
  await restored.forge.findBranch(name);
  expect(readJson(file)).toEqual(effects);
  await expect(restored.forge.merge({ ...pr, number: 9 }, pr.headSha, pr.baseSha)).rejects.toThrow(
    "Unknown PR",
  );
  await restored.forge.merge(pr, pr.headSha, pr.baseSha);
  writeJson(file, effects);
  const afterMerge = await createCrew(c, c.store);
  expect(await afterMerge.forge.findPullRequest(name)).toMatchObject({
    state: "merged",
    mergedBy: "crew",
  });
  expect(readJson(file)).toMatchObject({ merges: [name] });
}, 15000);
it("retains a committed tree across a drain, quarantines a changed graph, and never starts another Typist", async () => {
  const { c, active, control, checkpoint, batch } = await setup();
  const typist = vi.spyOn(c.typist, "run");
  const draining = {
    ...c,
    inject: (point: string) => {
      if (point === "annotate:after") control.abort();
    },
  };
  expect(await workflowRun(draining, active)).toBe(false);
  expect((await batch()).state).toBe("annotated");
  const saved = readJson<{ graphFingerprint: string; nextNodeIds: string[] }>(checkpoint);
  expect(saved.nextNodeIds).toEqual(["certify"]);
  writeJson(checkpoint, { ...saved, graphFingerprint: "incompatible" });
  await c.workbench.suspend();
  expect(c.workbench.entries().every((item) => !existsSync(item.worktree.path))).toBe(true);
  await c.workbench.restore();
  expect(await workflowRun({ ...c, signal: new AbortController().signal }, active)).toBe(true);
  expect(typist).toHaveBeenCalledOnce();
  expect((await batch()).state).toBe("merged");
  expect(await c.journal.list()).toContainEqual(
    expect.objectContaining({ outcome: "checkpoint_set_aside" }),
  );
}, 15000);
it("recovers a verifier failure by parking, not by spending the attempt limit", async () => {
  const { c, active, batch, checkpoint } = await setup();
  writeJson(checkpoint, { state: { input: "some-other-run" } });
  vi.spyOn(c.witness, "certify").mockRejectedValue(new WitnessError());
  expect(await workflowRun(c, active)).toBe(true);
  expect(await batch()).toMatchObject({ state: "parked", note: "witness_error" });
  expect(await actions(c, active).certify()).toBe("park");
  expect(c.witness.certify).toHaveBeenCalledOnce();
  expect((await batch()).attempts).toHaveLength(1);
}, 15000);
it("displays test and issue facts and honors a reviewer question on no change", async () => {
  const { c, active, batch } = await setup();
  const dir = join(c.workbench.repo, "tests");
  mkdirSync(dir);
  writeFileSync(join(dir, "test_double.py"), "");
  const issue = { rule: "S1", file: "examples/double.py", message: "an issue" };
  vi.spyOn(c.qualityGate, "baselineIssues").mockResolvedValue([
    { ...issue, line: 1 },
    { ...issue, line: 5 },
    issue,
  ]);
  const dispatch = vi
    .spyOn(agents, "dispatch")
    .mockResolvedValue({ batchId: active.batchId, brief: "standard", fallback: true });
  const review = vi
    .spyOn(agents, "review")
    .mockResolvedValue({ question: "What type?", fallback: false });
  vi.spyOn(c.typist, "run").mockResolvedValue({
    kind: "incomplete",
    message: "no changes",
    tokensUsed: 1,
  });
  expect(await workflowRun(c, active)).toBe(true);
  expect(dispatch.mock.calls[0]?.[0][0]).toMatchObject({
    hasTests: true,
    issues: [{ ...issue, line: 1 }],
  });
  expect(review).toHaveBeenCalledWith(["no changes"], "", expect.anything());
  expect(await batch()).toMatchObject({ state: "parked", note: "What type?" });
  expect(await actions(c, active).review()).toBe("park");
  expect(await c.journal.list()).toContainEqual(
    expect.objectContaining({ step: "dispatch", outcome: "fallback" }),
  );
}, 15000);
it("reuses the PR on moved base and passes through the diff and raw reasons on a fresh claim", async () => {
  const { c, active, batch } = await setup();
  const merge = vi
    .spyOn(c.forge, "merge")
    .mockResolvedValueOnce({ state: "base_moved", baseSha: "b".repeat(40) });
  const file = join(c.state, "answers.json");
  const answers = JSON.parse(readFileSync(file, "utf8"));
  answers[0].edits.push("float");
  answers[0].verdicts.push("certified");
  writeJson(file, answers);
  const op = actions(c, active);
  await expect(op.review()).resolves.toBe("claim");
  expect(await workflowRun(c, active)).toBe(true);
  const brief = readFileSync(join(c.state, `${active.batchId}-2.txt`), "utf8");
  expect(brief).toContain(`Base moved to ${"b".repeat(40)}`);
  expect(brief).toContain("+def double(x: int) -> int:");
  expect(merge).toHaveBeenCalledTimes(2);
  expect((await batch()).pullRequest).toMatchObject({ number: 1, state: "merged" });
}, 15000);
