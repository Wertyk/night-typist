import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { scriptedModel } from "@future-agi/omega-core/testing";
import {
  git,
  githubForge,
  Misconfiguration,
  Outage,
  readJson,
  readShift,
  sqliteState,
  WitnessError,
  writeJson,
} from "@night-typist/adapters";
import { planShift } from "@night-typist/application";
import { expect, it, onTestFinished, vi } from "vitest";
import { type Active, actions, load, unwrap } from "../src/actions.ts";
import * as agents from "../src/agents.ts";
import { createCrew } from "../src/crew.ts";
import { noteProblem } from "../src/crew-notes.ts";
import { runTarget } from "../src/index.ts";
import { retryOutages, ShiftEnded } from "../src/outages.ts";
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
  const config = readShift(resolve("shifts/boltons.json")).targets[0];
  if (!config || "error" in config) throw new Error("bad config");
  const c = await createCrew(
    {
      state,
      output: join(state, "out"),
      config,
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

it.each([401, 403])(
  "does not take the fallback when the model denies access (%i)",
  async (status) => {
    const { c, active, batch } = await setup();
    const model = scriptedModel({ turns: [Object.assign(new Error("denied"), { status })] });
    await expect(workflowRun(c, active, model)).rejects.toBeInstanceOf(Misconfiguration);
    expect(model.calls).toBe(1);
    expect((await batch()).state).toBe("planned");
  },
);
it("retries provider outages inside the agent, but not rejected answers or faulty models", async () => {
  const { c, active, batch } = await setup();
  const model = scriptedModel({
    turns: [
      new TypeError("fetch failed"),
      Object.assign(new Error("limited"), { status: 429 }),
      Object.assign(new Error("gateway"), { status: 502 }),
      new Error("invalid"),
      {
        toolCalls: [
          {
            id: "pick",
            name: "pick_batch",
            arguments: { batchId: active.batchId, brief: "retry" },
          },
        ],
      },
    ],
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(active.brief).toBe("retry");
  expect((await batch()).state).toBe("merged");
  expect((await c.journal.list()).filter((e) => e.step === "outage").map((e) => e.outcome)).toEqual(
    ["started", "ended"],
  );
}, 15000);
it("does not ask the model again after the reviewer has sent a question and the checkpoint was lost", async () => {
  const { c, active, batch, checkpoint, control } = await setup();
  const model = scriptedModel({
    turns: [
      {
        toolCalls: [
          { id: "p", name: "pick_batch", arguments: { batchId: active.batchId, brief: "do this" } },
        ],
      },
      { toolCalls: [{ id: "q", name: "ask_human", arguments: { question: "Which type?" } }] },
    ],
  });
  vi.spyOn(c.typist, "run").mockResolvedValue({
    kind: "incomplete",
    tokensUsed: 1,
    message: "nothing changed",
  });
  let before: unknown;
  const inject = (p: string) => {
    if (p === "review:before") before = readJson(checkpoint);
    if (p === "review:after") control.abort();
  };
  expect(await workflowRun({ ...c, inject }, active, model)).toBe(false);
  writeJson(checkpoint, before);
  const saved = c.store.get<Active>("active");
  if (!saved) throw new Error();
  expect(await workflowRun({ ...c, signal: new AbortController().signal }, saved, model)).toBe(
    true,
  );
  expect(model.calls).toBe(2);
  expect((await batch()).note).toBe("Which type?");
}, 15000);
it("recovers an outage after a shutdown, charging the whole interval only once", async () => {
  const { c, control } = await setup();
  const go = retryOutages(
    c.journal,
    c.signal,
    () => 50000,
    undefined,
    () => 10,
  );
  await expect(
    go("publish", async () => {
      control.abort();
      throw new Outage("offline");
    }),
  ).rejects.toThrow();
  const resumed = retryOutages(
    c.journal,
    new AbortController().signal,
    () => 50000,
    async () => {},
    () => 10010,
  );
  await resumed("clone", async () => "ok");
  let first = true;
  await resumed("publish", async () => {
    if (first) {
      first = false;
      throw new Outage("offline");
    }
    return 1;
  });
  expect((await c.journal.list()).filter((e) => e.step === "outage")).toMatchObject([
    { outcome: "started" },
    { outcome: "ended", evidence: { durationMs: "10000" } },
  ]);
});
it.each(["misconfigured", "shift_end", "interrupted"])(
  "leaves the active batch resumable at %s",
  async (end) => {
    const { c, active, control, batch } = await setup();
    const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
    if (end === "interrupted") control.abort();
    else
      vi.spyOn(c.forge, "headOfBaseBranch").mockRejectedValueOnce(
        end === "shift_end" ? new ShiftEnded() : new Misconfiguration("Invalid token rights"),
      );
    const data = await runTarget(c, progress);
    expect(data.endReason).toBe(end);
    expect(data.numbers.parked).toBe(0);
    if (end === "misconfigured") expect(data.wentWrong[0]?.text).toBe("Invalid token rights");
    if (end !== "interrupted") expect(c.store.get<Active>("active")?.batchId).toBe(active.batchId);
    expect((await batch()).state).toBe("planned");
  },
);
it("recognizes the unexpected park from a pre-update night without reopening ordinary parks", async () => {
  const { c, active, batch } = await setup();
  const op = actions(c, active);
  await op.claim();
  const reason = "ENOTEMPTY, Directory not empty: '[repo]/.local/night/target/home-KgqANM'";
  await c.journal.append({
    type: "error",
    step: "unexpected",
    batch: active.batchId,
    attempt: 1,
    outcome: reason,
    evidence: { batch: active.batchId },
  });
  active.reason = reason;
  await op.park();
  for (const other of (await c.store.list()).slice(1))
    await c.store.save({ ...other, state: "parked", note: reason });
  const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
  const report = await runTarget(c, progress);
  expect(report.wentWrong.map((e) => e.text)).toContain(reason);
  expect((await batch()).state).toBe("merged");
  expect(report.numbers).toMatchObject({ attempts: 1, merged: 1, parked: 3 });
}, 15000);
it("gives an unexpected crew park one last turn after ordinary work without repeating publication", async () => {
  const { c, active, batch } = await setup();
  const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
  // Keep the base fixed: a genuinely moved base would require a fresh attempt.
  const file = join(c.state, "answers.json");
  const answers = JSON.parse(readFileSync(file, "utf8"));
  answers[1].verdicts = ["needs_human"];
  writeJson(file, answers);
  vi.spyOn(c.qualityGate, "gate").mockRejectedValueOnce(new Error("crew lost its place"));
  const initial = await runTarget({ ...c, limit: 1 }, progress);
  expect(initial.endReason).toBe("max_batches");
  expect((await batch()).state).toBe("parked");
  const restarted = await createCrew(c, c.store);
  const expired = await runTarget({ ...restarted, end: 1 }, progress);
  expect(expired.endReason).toBe("shift_end");
  expect((await batch()).state).toBe("parked");
  const report = await runTarget(restarted, progress);
  expect(report.numbers).toMatchObject({ merged: 1, parked: 3, attempts: 6, tokensUsed: 61 });
  expect(report.wentWrong.map((e) => e.text)).toContain("crew lost its place");
  const records = (await c.journal.list()).filter((e) => e.step === "record");
  expect(records).toHaveLength(5);
  expect(records[0]).toMatchObject({ batch: active.batchId, outcome: "parked" });
  expect(records.at(-1)).toMatchObject({ batch: active.batchId, outcome: "merged" });
  const effects = readJson<Record<string, string[]>>(join(c.state, "effects.json"));
  for (const key of ["pushes", "opens", "merges"])
    expect(effects[key]?.filter((name) => name === `nt/${active.batchId}`)).toHaveLength(1);
}, 30000);
it.each(["facts", "typist"])(
  "retries a persistent unexpected %s failure just once, even across restarts",
  async (step) => {
    const { c, batch } = await setup();
    const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
    for (const other of (await c.store.list()).slice(1))
      await c.store.save({ ...other, state: "parked", note: "human" });
    const error = new Error("crew broke");
    const call =
      step === "facts"
        ? vi.spyOn(c.workbench, "refresh").mockRejectedValue(error)
        : vi.spyOn(c.typist, "run").mockRejectedValue(error);
    await runTarget(c, progress);
    await runTarget(c, progress);
    expect(call).toHaveBeenCalledTimes(2);
    expect((await batch()).state).toBe("parked");
    expect((await c.journal.list()).filter((e) => e.step === "unexpected")).toHaveLength(2);
  },
  15000,
);
it("recovers an annotated attempt on the last turn without losing the tree or charging twice", async () => {
  const { c, batch } = await setup();
  const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
  for (const other of (await c.store.list()).slice(1))
    await c.store.save({ ...other, state: "parked", note: "human" });
  vi.spyOn(c.witness, "certify").mockRejectedValueOnce(new Error("crew interrupted"));
  expect((await runTarget({ ...c, limit: 1 }, progress)).endReason).toBe("max_batches");
  expect((await runTarget(c, { ...progress, tokenBudget: 10 })).endReason).toBe("token_budget");
  const restarted = await createCrew(c, c.store);
  const typist = vi.spyOn(restarted.typist, "run");
  const report = await runTarget(restarted, progress);
  expect((await batch()).state).toBe("merged");
  expect(typist).not.toHaveBeenCalled();
  expect(report.numbers).toMatchObject({ attempts: 1, tokensUsed: 10 });
}, 15000);
it.each(["push", "openPullRequest", "merge"] as const)(
  "keeps a failed %s intent recoverable on the last turn",
  async (action) => {
    const { c, batch } = await setup();
    for (const other of (await c.store.list()).slice(1))
      await c.store.save({ ...other, state: "parked", note: "human" });
    const write = vi.spyOn(c.forge, action).mockRejectedValueOnce(new Error("crew lost write"));
    const run = vi.spyOn(c.typist, "run");
    const report = await runTarget(c, {
      tokens: 0,
      tokenBudget: 100,
      completed: 0,
      common: c.store,
    });
    expect(report.wentWrong.map((e) => e.text)).toEqual(["crew lost write"]);
    expect((await batch()).state).toBe("merged");
    expect(c.store.pending()).toEqual([]);
    expect(run).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledTimes(2);
  },
  15000,
);
it("does not begin a new batch if checking another merge used up the time left", async () => {
  const { c, active, batch, checkpoint } = await setup();
  const probe = vi.spyOn(c.workbench, "mergeTree").mockResolvedValueOnce(null);
  await workflowRun(c, active);
  expect((await batch()).pullRequest?.tree).toBe("unverified");
  c.store.put("active", null);
  rmSync(checkpoint);
  probe.mockImplementationOnce(async () => {
    vi.spyOn(Date, "now").mockReturnValue(c.end + 1);
    return { same: true };
  });
  const next = vi.spyOn(c.typist, "run");
  const data = await runTarget(c, { tokens: 0, tokenBudget: 100, completed: 0, common: c.store });
  expect(data.endReason).toBe("shift_end");
  expect(next).not.toHaveBeenCalled();
}, 15000);
it("does not retry unavailable responses after the deadline", async () => {
  const { c, active } = await setup();
  const op = actions({ ...c, end: Date.now() - 1 }, active);
  await op.claim();
  vi.spyOn(c.typist, "run").mockResolvedValueOnce({ kind: "unavailable", tokensUsed: 1 });
  await expect(op.annotate()).rejects.toBeInstanceOf(ShiftEnded);
  expect(c.typist.run).toHaveBeenCalledOnce();
});
it("retains specific explanations through a lost annotation receipt and never repeats a stored review", async () => {
  const { c, active, batch } = await setup();
  const op = actions(c, active);
  await op.claim();
  const run = c.typist.run;
  vi.spyOn(c.typist, "run").mockImplementation(async (...args) => ({
    ...(await run(...args)),
    omissions: { f: "No valid hint" },
    anyReasons: { "f.x": "Protocol is dynamic" },
  }));
  vi.spyOn(c.store, "save").mockRejectedValueOnce(new Error("lost receipt"));
  await expect(op.annotate()).rejects.toThrow("lost receipt");
  await op.annotate();
  expect((await batch()).attempts[0]?.omissions).toEqual({ f: "No valid hint" });
  expect((await batch()).attempts[0]?.anyReasons).toEqual({ "f.x": "Protocol is dynamic" });
  expect(c.typist.run).toHaveBeenCalledOnce();
  const signature = `f(${Array.from({ length: 25 }, (_, i) => `arg${i}: int`).join(", ")}) -> str`;
  active.review = { attempt: 1, reasons: ["wrong"], diff: `+def ${signature}:\n+    pass` };
  const handler = agents.answers(c, active);
  expect(await handler.review({ feedback: " " })).toMatchObject({ accepted: false });
  expect(await handler.review({ feedback: "fix this" })).toMatchObject({ accepted: true });
  expect(await handler.review({ question: "override?" })).toMatchObject({ accepted: false });
  expect((await c.journal.list()).at(-1)?.evidence.signatures).toBe(signature);
  await op.feedback();
  await op.feedback();
  expect(active.attempt).toBe(2);
  expect(active.retry?.feedback).toBe("fix this");
});
it("accepts individual test files in the survey and does not let the dispatcher call workflow tools", async () => {
  const { c, active, batch } = await setup();
  c.config.tests = ["test_double.py"];
  writeFileSync(join(c.workbench.repo, "test_double.py"), "");
  const bad = { toolCalls: [{ id: "invalid", name: "merge", arguments: {} }] };
  const model = scriptedModel({ turns: [bad, bad, bad, bad] });
  const merge = vi.spyOn(c.forge, "merge");
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.requests[0]?.tools.map((t) => t.name)).toEqual(["pick_batch"]);
  expect(
    JSON.parse(String(model.requests[0]?.messages.find((m) => m.role === "user")?.content))[0]
      .hasTests,
  ).toBe(true);
  expect(active.brief).toBe("Annotate only the listed functions.");
  expect((await batch()).state).toBe("merged");
  expect(merge).toHaveBeenCalledOnce();
}, 15000);
it("loads the six libraries in order with root defaults and three functions per batch", () => {
  const targets = readShift(resolve("shifts/night-1.json")).targets;
  expect(targets.map((t) => t.name)).toEqual([
    "sqlparse",
    "toolz",
    "cachetools",
    "jmespath.py",
    "python-sortedcontainers",
    "boltons",
  ]);
  expect(targets.at(-1)).toEqual(readShift(resolve("shifts/boltons.json")).targets[0]);
  expect(targets.at(-1)).toMatchObject({ minPython: "3.7" });
  for (const t of targets)
    expect(t).toMatchObject({
      fork: `Wertyk/${t.name}`,
      project: `Wertyk_${t.name}`,
      maxFunctions: 3,
      pythonPath: [t.name === "cachetools" || t.name === "python-sortedcontainers" ? "src" : "."],
    });
});
it("backs off to five minutes, journals only boundaries and never retries past the deadline", async () => {
  const { c } = await setup();
  let now = 0;
  const delays: number[] = [];
  const run = retryOutages(
    c.journal,
    c.signal,
    () => 1000000,
    async (ms) => {
      delays.push(ms);
      now += ms;
    },
    () => now,
  );
  await expect(
    run("clone", async () => {
      throw new Outage("offline");
    }),
  ).rejects.toThrow("shift_end");
  expect(delays).toEqual([5000, 10000, 20000, 40000, 80000, 160000, 300000, 300000, 85000]);
  expect((await c.journal.list()).filter((e) => e.step === "outage")).toHaveLength(1);
  expect(await run("clone", async () => 42)).toBe(42);
  expect(
    (await c.journal.list()).filter((e) => e.step === "outage").at(-1)?.evidence.durationMs,
  ).toBe("1000000");
});
it("replays every outside step through a server outage, even after push, open and merge", async () => {
  const { c, active, batch } = await setup();
  let down = true;
  const http = createServer((req, res) => {
    if (down) req.socket.destroy();
    else res.end(JSON.stringify({ object: { sha: "up" } }));
    down = !down;
  });
  await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
  onTestFinished(() => {
    http.close();
  });
  const addr = http.address();
  if (!addr || typeof addr === "string") throw new Error("no port");
  const probe = githubForge({
    repo: ".",
    fork: "u/r",
    token: "token",
    api: `http://127.0.0.1:${addr.port}`,
    base: "main",
  });
  const recover = async () => {
    try {
      await probe.headOfBaseBranch();
    } catch (error) {
      await probe.headOfBaseBranch();
      throw error;
    }
  };
  const original = c.forge.headOfBaseBranch;
  vi.spyOn(c.forge, "headOfBaseBranch").mockImplementationOnce(async () => {
    await recover();
    return original();
  });
  vi.spyOn(c.qualityGate, "baselineIssues").mockImplementationOnce(async () => {
    await recover();
    return [];
  });
  vi.spyOn(c.typist, "run").mockImplementationOnce(async () => {
    await recover();
    throw new Error();
  });
  vi.spyOn(c.witness, "certify").mockImplementationOnce(async () => {
    await recover();
    throw new Error();
  });
  vi.spyOn(c.qualityGate, "gate").mockImplementationOnce(async () => {
    await recover();
    throw new Error();
  });
  const forge = { ...c.forge };
  vi.spyOn(c.forge, "push").mockImplementationOnce(async (...args) => {
    const r = await forge.push(...args);
    await recover();
    return r;
  });
  vi.spyOn(c.forge, "openPullRequest").mockImplementationOnce(async (...args) => {
    const r = await forge.openPullRequest(...args);
    await recover();
    return r;
  });
  vi.spyOn(c.forge, "merge").mockImplementationOnce(async (...args) => {
    const r = await forge.merge(...args);
    await recover();
    return r;
  });
  expect(await workflowRun(c, active)).toBe(true);
  expect((await batch()).attempts).toHaveLength(1);
  expect((await batch()).state).toBe("merged");
  const effects = readJson<Record<string, string[]>>(join(c.state, "effects.json"));
  for (const name of ["runs", "pushes", "opens", "merges"]) expect(effects[name]).toHaveLength(1);
  expect((await c.journal.list()).filter((e) => e.step === "outage").map((e) => e.outcome)).toEqual(
    Array(7).fill(["started", "ended"]).flat(),
  );
}, 15000);
it("clears abandoned homes and clone staging areas on restart without touching unrelated data", async () => {
  const { c } = await setup();
  const paths = ["home-KgqANM", "cloning", "remote.tmp", "seed", "home-not-ours", "other"];
  for (const name of paths) mkdirSync(join(c.state, name));
  await createCrew(c, c.store);
  expect(paths.filter((name) => existsSync(join(c.state, name)))).toEqual([
    "home-not-ours",
    "other",
  ]);
});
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
  expect(agents.provider(false).id).toBe("ollama:deepseek-v4.1-flash:1214-cloud");
  expect(agents.provider(true).id).toBe("recorded");
});
it("uses the same night model for the Typist and the workflow agents", () => {
  const config = readFileSync("config/typist.toml", "utf8");
  const flash = config.split("[model_profiles.flash]")[1]?.split(/^\[/m)[0];
  const provider = flash?.match(/^provider_profile\s*=\s*"([^"]+)"/m)?.[1];
  const model = flash?.match(/^base_model\s*=\s*"([^"]+)"/m)?.[1];
  expect(agents.nightModel).toBe(`${provider}:${model}`);
});
it.each(["publish", "await_gate"] as const)(
  "does not request a gate after a terminal PR during %s",
  async (step) => {
    const { c, active, batch } = await setup();
    const op = actions(c, active);
    await expect(load(c, "unknown")).rejects.toThrow("Unknown batch");
    await expect(op.judge()).rejects.toThrow("Step not due");
    await op.claim();
    await expect(op.review_facts()).rejects.toThrow("without reasons");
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
it("spends the redelivery once per target, even when a different batch goes blind", async () => {
  const { c } = await setup();
  const blind = { status: "blind", issues: [] } as const;
  const gate = vi
    .spyOn(c.qualityGate, "gate")
    .mockResolvedValueOnce(blind)
    .mockResolvedValueOnce({ status: "passed", issues: [] })
    .mockResolvedValue(blind);
  const patch = vi.spyOn(c.forge, "setPullRequestState");
  const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
  const data = await runTarget(c, progress);
  expect(data.endReason).toBe("misconfigured");
  expect(progress.completed).toBe(1);
  expect(data.numbers).toMatchObject({ attempts: 1, tokensUsed: 20, merged: 1, parked: 0 });
  expect(patch.mock.calls.map(([pr, state]) => [pr.number, state])).toEqual([
    [1, "closed"],
    [1, "open"],
  ]);
  expect(gate).toHaveBeenCalledTimes(3);
  expect((await c.store.list())[1]).toMatchObject({
    state: "planned",
    attempts: [],
    pullRequest: { number: 2, state: "open" },
  });
}, 15000);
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
it("skips a checkpointed agent whose validated tool answer was stored before a crash", async () => {
  const { c, active, batch, checkpoint } = await setup();
  const model = scriptedModel({
    id: "one",
    turns: [
      {
        toolCalls: [
          {
            id: "pick",
            name: "pick_batch",
            arguments: { batchId: active.batchId, brief: "chosen" },
          },
        ],
      },
    ],
  });
  let prior: unknown;
  const inject = (p: string) => {
    if (p === "dispatch:before") prior = readJson(checkpoint);
  };
  const ctrl = new AbortController();
  await workflowRun(
    {
      ...c,
      signal: ctrl.signal,
      inject: (p) => {
        inject(p);
        if (p === "dispatch:after") ctrl.abort();
      },
    },
    active,
    model,
  );
  expect(prior).toMatchObject({ nextNodeIds: ["dispatch"] });
  writeJson(checkpoint, prior);
  const saved = c.store.get<Active>("active");
  expect(saved?.brief).toBe("chosen");
  expect(await workflowRun(c, saved ?? active, model)).toBe(true);
  expect(model.calls).toBe(1);
  expect((await batch()).state).toBe("merged");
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
it("surveys the current base and closes a fully hinted batch without claiming or calling an agent", async () => {
  const { c, active, batch } = await setup();
  const survey = await c.surveyor.survey();
  const current = vi.spyOn(c.surveyor, "survey").mockResolvedValue({
    ...survey,
    files: survey.files.map((f) => ({
      ...f,
      functions: f.functions.map((fn) => ({ ...fn, annotated: true })),
    })),
  });
  const model = scriptedModel({ turns: ["no"] });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(current).toHaveBeenCalledOnce();
  expect(model.calls).toBe(0);
  expect(await batch()).toMatchObject({ state: "already_done", attempts: [] });
  expect(await c.journal.list()).toContainEqual(
    expect.objectContaining({ step: "record", outcome: "already_done" }),
  );
});
function pick(batchId: string, brief: string) {
  return { toolCalls: [{ id: "pick", name: "pick_batch", arguments: { batchId, brief } }] };
}

it("gives the Dispatcher only selection facts, then one chance to repair a refused note", async () => {
  const { c, active, batch } = await setup();
  const first = await batch();
  const [, prior, other] = await c.store.list();
  if (!prior || !other) throw new Error("Missing siblings");
  await c.store.save({ ...prior, file: first.file, state: "parked", note: "secret feedback" });
  await c.store.save({ ...other, state: "parked", note: "unrelated" });
  const rejected = "Keep annotations minimal and permissive (Any/object/TypeVar)";
  const good = "Tests are missing. Watch for trouble like the earlier batch in this file.";
  const model = scriptedModel({
    turns: [pick(first.batchId, rejected), pick(first.batchId, good)],
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.calls).toBe(2);
  const messages = model.requests[0]?.messages;
  const instructions = String(messages?.find((m) => m.role === "system")?.content);
  for (const term of [
    "50 words",
    "complexity",
    "SonarQube",
    "tests",
    "readers",
    "failed",
    "signatures",
    "aliases",
    "commands",
  ])
    expect(instructions).toContain(term);
  const payload = String(messages?.find((m) => m.role === "user")?.content);
  expect(JSON.parse(payload)[0]).toMatchObject({
    batchId: first.batchId,
    hasTests: false,
    readsAnnotations: false,
    failedBatches: [prior.batchId],
    functions: [{ complexity: 1, line: 1 }],
  });
  expect(payload).not.toMatch(/secret feedback|unrelated|return x/);
  expect(JSON.stringify(model.requests[1]?.messages)).toMatch(/Please revise.*type/i);
  expect(c.store.get(`dispatch:${first.batchId}`)).toBe(good);
  const brief = readFileSync(join(c.state, `${first.batchId}-1.txt`), "utf8");
  expect(brief).toContain(good);
  expect(brief).not.toContain(rejected);
  expect((await c.journal.list()).filter((e) => e.step === "dispatch")).toMatchObject([
    { outcome: "refused", evidence: { note: rejected, reason: expect.stringMatching(/type/i) } },
    { outcome: "picked" },
  ]);
}, 15000);

it("keeps both refusals and uses the standard dispatch note without asking a third time", async () => {
  const { c, active } = await setup();
  const notes = ["run the existing parser tests", "add no docstrings beyond a one-line summary"];
  const model = scriptedModel({
    turns: [...notes, "Too late"].map((note) => pick(active.batchId, note)),
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.calls).toBe(2);
  expect(active.brief).toBe("Annotate only the listed functions.");
  const history = (await c.journal.list()).filter((e) => e.step === "dispatch");
  expect(history.map((e) => e.outcome)).toEqual(["refused", "refused", "fallback"]);
  expect(history.slice(0, 2).map((e) => e.evidence.note)).toEqual(notes);
}, 15000);

it("rejects prescriptions even without Markdown and accepts a fifty-word reason", () => {
  const fifty = "Tests cover these lines and complexity is low. Watch closely. ".repeat(5).trim();
  for (const note of [
    "`key`",
    "get(key)->value",
    "Use Any",
    "Prefer Optional",
    "Union",
    "Dict",
    "List",
    "typing",
    "TypeVar",
    "Use Hashable for keys",
    "Use str for names",
    "from collections.abc import Sized",
    "Define a local alias",
    "Use get(key, default=None)",
    "key: Widget",
    "Add a docstring",
    "pytest -q",
    "./.typist/check foo.py",
    "git status",
    "Use Widget",
    "Prefer OrderedDict",
    "echo hello",
    "ls -la",
    "mypy",
    "Use Node[Key]",
    `${fifty} More.`,
  ])
    expect(noteProblem(note), note).toBeTruthy();
  expect(noteProblem(fifty)).toBeUndefined();
  expect(noteProblem("This batch is complex: Watch the lines with open issues.")).toBeUndefined();
  expect(noteProblem("Use Widget", ["Expected Widget, got str"])).toBeUndefined();
  expect(noteProblem("Use Any", ["Unexpected Anything"])).toBeTruthy();
  expect(noteProblem("mypy reported Optional", ["Expected Optional"])).toBeUndefined();
});

it("lets the Reviewer cite a reported type, not a guess from the diff", async () => {
  const { c, active } = await setup();
  const file = join(c.state, "answers.json");
  const data = JSON.parse(readFileSync(file, "utf8"));
  Object.assign(data[0], { verdicts: ["rejected"], reason: 'mypy expected "Optional[str]"' });
  writeJson(file, data);
  const note = "The check expected Optional[str]. Is the return value missing?";
  const model = scriptedModel({
    turns: [
      pick(active.batchId, "Low complexity."),
      { toolCalls: [{ id: "r", name: "send_back", arguments: { feedback: "Use int" } }] },
      { toolCalls: [{ id: "q", name: "ask_human", arguments: { question: note } }] },
    ],
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.calls).toBe(3);
  expect(JSON.stringify(model.requests[2]?.messages)).toMatch(/Please revise.*Witness.*mypy/);
  expect(c.store.get(`review:${active.batchId}:1`)).toEqual({ question: note });
  expect((await c.journal.list()).filter((e) => e.step === "review")).toMatchObject([
    { outcome: "refused", evidence: { note: "Use int" } },
    { outcome: "ask_human" },
  ]);
}, 15000);

it("does not treat a Typist failure as type evidence or forward either refused review", async () => {
  const { c, active } = await setup();
  vi.spyOn(c.typist, "run").mockResolvedValueOnce({
    kind: "incomplete",
    tokensUsed: 1,
    message: "Any was my guess",
  });
  const file = join(c.state, "answers.json");
  const data = JSON.parse(readFileSync(file, "utf8"));
  data[0].edits.push("int");
  data[0].verdicts.push("certified");
  writeJson(file, data);
  const model = scriptedModel({
    turns: [
      pick(active.batchId, "Small batch."),
      { toolCalls: [{ id: "q", name: "ask_human", arguments: { question: "Use Any instead?" } }] },
      { toolCalls: [{ id: "r", name: "send_back", arguments: { feedback: "Run pytest" } }] },
    ],
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.calls).toBe(3);
  expect(active.retry?.feedback).toBe("Any was my guess");
  expect((await c.journal.list()).filter((e) => e.step === "review").map((e) => e.outcome)).toEqual(
    ["refused", "refused", "fallback"],
  );
}, 15000);

it("displays test and issue facts and honors a reviewer question on no change", async () => {
  const { c, active, batch } = await setup();
  const survey = await c.surveyor.survey();
  vi.spyOn(c.surveyor, "survey").mockResolvedValue({
    ...survey,
    files: survey.files.map((f) => ({
      ...f,
      functions: f.functions.map((fn) => ({ ...fn, line: 5, complexity: 18 })),
    })),
  });
  const dir = join(c.workbench.repo, "tests");
  mkdirSync(dir);
  writeFileSync(join(dir, "test_double.py"), "");
  const issue = { rule: "S1", file: "examples/double.py", message: "an issue" };
  vi.spyOn(c.qualityGate, "baselineIssues").mockResolvedValue([
    { ...issue, line: 1 },
    { ...issue, line: 5 },
    issue,
  ]);
  const invalid = {
    toolCalls: [
      { id: "bad", name: "pick_batch", arguments: { batchId: "not-offered", brief: "wrong" } },
    ],
  };
  const model = scriptedModel({
    id: "mistakes",
    turns: [
      invalid,
      "done",
      "no tool",
      "approve",
      { toolCalls: [{ id: "q", name: "ask_human", arguments: { question: "What type?" } }] },
    ],
  });
  vi.spyOn(c.typist, "run").mockResolvedValue({
    kind: "incomplete",
    message: "no changes",
    tokensUsed: 1,
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.calls).toBe(5);
  const facts = model.requests[0]?.messages.find((m) => m.role === "user")?.content;
  expect(JSON.parse(String(facts))[0]).toMatchObject({
    hasTests: true,
    issues: [{ ...issue, line: 5 }],
    functions: [{ line: 5, complexity: 18 }],
  });
  expect(String(facts)).toContain("complexity");
  expect(model.requests[3]?.tools.map((t) => t.name)).toEqual(["send_back", "ask_human"]);
  expect(
    JSON.parse(String(model.requests[3]?.messages.find((m) => m.role === "user")?.content)),
  ).toMatchObject({ reasons: ["no changes"], diff: "" });
  expect(await batch()).toMatchObject({ state: "parked", note: "What type?" });
  expect(await actions(c, active).feedback()).toBe("park");
  expect(await c.journal.list()).toContainEqual(
    expect.objectContaining({ step: "dispatch", outcome: "fallback" }),
  );
}, 15000);
it("replays a completed Omega tool from its journal when the checkpoint lags", async () => {
  const { c, active, control, checkpoint, batch } = await setup();
  let prior: unknown;
  const inject = (p: string) => {
    if (p === "annotate:before") prior = readJson(checkpoint);
    if (p === "annotate:after") control.abort();
  };
  expect(await workflowRun({ ...c, inject }, active)).toBe(false);
  writeJson(checkpoint, prior);
  const resumed = vi.fn();
  expect(
    await workflowRun({ ...c, signal: new AbortController().signal, inject: resumed }, active),
  ).toBe(true);
  expect(resumed).not.toHaveBeenCalledWith("annotate:before");
  expect((await batch()).state).toBe("merged");
  expect((await c.journal.list()).filter((e) => e.step === "typist")).toHaveLength(1);
}, 15000);
it.each(["certified", "rejected", "needs_human", "error"] as const)(
  "advance: verifies the actual merge against its parent and stops only the unsafe library (%s)",
  async (verdict) => {
    const { c, batch } = await setup();
    const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
    const remote = join(c.state, "remote.git");
    let receipt = "",
      parent = "";
    vi.spyOn(c.forge, "merge").mockImplementationOnce(async (_pr, head, base) => {
      const commit = (tree: string, p: string) =>
        git(
          remote,
          "-c",
          "user.name=test",
          "-c",
          "user.email=x@y",
          "commit-tree",
          tree,
          "-p",
          p,
          "-m",
          "parallel change",
        );
      const tree = await git(remote, "rev-parse", `${base}^{tree}`);
      parent = await commit(tree, base);
      receipt = await commit(tree, parent);
      await git(remote, "update-ref", "refs/heads/master", receipt, base);
      expect(await git(remote, "rev-parse", `${head}^{tree}`)).not.toBe(tree);
      return receipt;
    });
    const certify = c.witness.certify;
    const audit = vi
      .spyOn(c.witness, "certify")
      .mockImplementationOnce(certify)
      .mockImplementationOnce(async (tree, file, headSha) => {
        expect(await git(tree.path, "rev-parse", `${headSha}^`)).toBe(parent);
        expect(await git(tree.path, "rev-parse", "HEAD")).toBe(headSha);
        const cert = (await batch()).attempts[0]?.certificate;
        if (!cert || verdict === "error") throw new WitnessError();
        return { ...cert, headSha, baseSha: parent, file, verdict };
      });
    const report = await runTarget({ ...c, limit: 2 }, progress);
    expect(audit.mock.calls[1]?.[2]).toBe(receipt);
    expect((await batch()).state).toBe("merged");
    expect(report.wentWrong).toContainEqual(
      expect.objectContaining({
        text: "merged_on_moved_base",
        evidence: expect.objectContaining({ merge: receipt, parent }),
      }),
    );
    expect(report.numbers.merged).toBe(verdict === "certified" ? 2 : 1);
    if (verdict !== "certified") {
      expect(JSON.stringify(report.wentWrong)).toMatch(/stopped/i);
      expect((await runTarget(c, progress)).numbers.merged).toBe(1);
      expect((await c.store.list())[1]?.state).toBe("planned");
    }
  },
  20000,
);
it("reconciles all old intents, including a merge parked by an earlier release, without a new action", async () => {
  const { c, active, batch } = await setup();
  const op = actions(c, active);
  await op.claim();
  await op.annotate();
  await op.certify();
  await op.publish();
  await op.await_gate();
  await op.judge_gate();
  const published = await batch();
  const pr = published.pullRequest;
  if (!pr) throw new Error();
  await c.forge.merge(pr, pr.headSha, pr.baseSha);
  const prefix = `nt/${active.batchId}@${pr.headSha.slice(0, 12)}`;
  await c.store.recordIntent(`${prefix}/merge`);
  await c.store.recordIntent(`${prefix}/reopen_pr`);
  await c.store.save({ ...published, state: "parked", note: "bad reply" });
  const merge = vi.spyOn(c.forge, "merge");
  const report = await runTarget(
    { ...c, end: 1 },
    { tokens: 0, tokenBudget: 1, completed: 0, common: c.store },
  );
  expect(report.numbers).toMatchObject({ merged: 1, parked: 0 });
  expect(c.store.pending()).toEqual([]);
  expect(merge).not.toHaveBeenCalled();
  expect((await batch()).pullRequest).toMatchObject({ tree: "certified" });
}, 15000);
it("retries a dropped fetch after a squash merge without another PUT or lookup", async () => {
  const { c, active, batch } = await setup();
  const remote = join(c.state, "remote.git");
  const shim = join(c.state, "git");
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const put = vi.spyOn(c.forge, "merge").mockImplementation(async (_pr, head, base) => {
    const tree = await git(remote, "rev-parse", `${head}^{tree}`);
    const sha = await git(
      remote,
      "-c",
      "user.name=test",
      "-c",
      "user.email=x@y",
      "commit-tree",
      tree,
      "-p",
      base,
      "-m",
      "squash",
    );
    await git(remote, "update-ref", `refs/heads/${c.config.base}`, sha, base);
    writeFileSync(
      shim,
      `#!/bin/sh
if [ "$1" = fetch ] && [ ! -e "$0.used" ]; then
  touch "$0.used"
  echo 'connection reset by peer' >&2
  exit 128
fi
PATH="\${PATH#*:}" exec git "$@"`,
      { mode: 0o755 },
    );
    vi.stubEnv("PATH", `${c.state}:${process.env.PATH}`);
    vi.spyOn(c.forge, "findPullRequest").mockRejectedValue(new Error("unexpected lookup"));
    return sha;
  });
  expect(await workflowRun(c, active)).toBe(true);
  expect(existsSync(`${shim}.used`)).toBe(true);
  expect(put).toHaveBeenCalledOnce();
  expect((await batch()).attempts[0]?.merge).toMatchObject({ tree: "certified" });
  expect((await c.journal.list()).filter((e) => e.step === "outage")).toMatchObject([
    { outcome: "started", evidence: { step: "merge" } },
    { outcome: "ended" },
  ]);
}, 15000);
it("rechecks an unreadable merge before more work, at library end and on expired restart", async () => {
  const { c, active, batch } = await setup();
  const progress = { tokens: 0, tokenBudget: 100, completed: 0, common: c.store };
  const compare = c.workbench.mergeTree;
  const seen: string[] = [];
  const probe = vi.spyOn(c.workbench, "mergeTree").mockImplementation(async (head, sha) => {
    seen.push(head);
    return head === seen[0] ? null : compare(head, sha);
  });
  const put = vi.spyOn(c.forge, "merge");
  const report = await runTarget({ ...c, limit: 2 }, progress);
  const first = (await batch()).attempts[0]?.headSha;
  expect(report.numbers.merged).toBe(2);
  expect(seen).toEqual([first, first, expect.not.stringMatching(`^${first}$`), first]);
  expect((await batch()).pullRequest?.tree).toBe("unverified");
  expect(report.wentWrong.filter((line) => line.text === "merge_tree_unverified")).toHaveLength(1);
  expect(JSON.stringify(report.wentWrong)).not.toMatch(/stopped|certified against/i);
  probe.mockRestore();
  await runTarget({ ...c, end: 1 }, progress, "recover");
  expect(put).toHaveBeenCalledTimes(2);
  expect((await batch()).pullRequest?.tree).toBe("certified");
  expect((await batch()).attempts[0]?.merge?.tree).toBe("certified");
  expect(
    (await c.store.lookup(`nt/${active.batchId}@${first?.slice(0, 12)}/merge`))?.receipt,
  ).toMatchObject({ tree: "certified" });
}, 15000);
it("stops before the next batch if the second comparison finds an uncertified moved tree", async () => {
  const { c, batch } = await setup();
  vi.spyOn(c.workbench, "mergeTree")
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({
      same: false,
      parent: "a".repeat(40),
      worktree: { path: c.workbench.repo },
    });
  const report = await runTarget(c, { tokens: 0, tokenBudget: 100, completed: 0, common: c.store });
  expect(report.endReason).toBe("library_stopped");
  expect((await batch()).attempts[0]?.merge).toMatchObject({
    tree: "moved",
    verification: "witness_error",
  });
  expect(report.wentWrong.map((e) => e.text)).toContain("merged_on_moved_base");
  expect((await c.store.list())[1]?.state).toBe("planned");
}, 15000);
it("gives a dropped recheck its bounded recovery window even at cutoff", async () => {
  const now = vi.spyOn(Date, "now");
  const { c, batch } = await setup();
  const compare = vi
    .spyOn(c.workbench, "mergeTree")
    .mockImplementationOnce(async () => {
      now.mockReturnValue(c.end + 1);
      return null;
    })
    .mockRejectedValueOnce(new Outage("fetch timed out"));
  const report = await runTarget(c, { tokens: 0, tokenBudget: 100, completed: 0, common: c.store });
  expect(report.endReason).toBe("shift_end");
  expect(compare).toHaveBeenCalledTimes(3);
  expect((await batch()).pullRequest?.tree).toBe("certified");
  expect(report.numbers.attempts).toBe(1);
}, 15000);
it("confirms equal trees in the ledger and the stored merge receipt", async () => {
  const { c, active, batch } = await setup();
  expect(await workflowRun(c, active)).toBe(true);
  const attempt = (await batch()).attempts[0];
  expect(attempt?.merge).toMatchObject({ tree: "certified" });
  expect(
    (await c.store.lookup(`nt/${active.batchId}@${attempt?.headSha?.slice(0, 12)}/merge`))?.receipt,
  ).toMatchObject({ tree: "certified" });
}, 15000);
it.each(["push", "open_pr", "close_pr", "reopen_pr", "merge"])(
  "rebuilds the missing active pointer for %s without repeating an effect",
  async (action) => {
    const { c, active, batch } = await setup();
    const op = actions(c, active);
    await op.claim();
    await op.annotate();
    await op.certify();
    const record = c.ledger.recordOutcome;
    const outcome = vi.spyOn(c.ledger, "recordOutcome").mockImplementation(async (key, value) => {
      if (key.endsWith(`/${action}`)) throw new Error("cut before receipt");
      await record(key, value);
    });
    if (action === "close_pr" || action === "reopen_pr")
      vi.spyOn(c.qualityGate, "gate").mockResolvedValueOnce({ status: "blind", issues: [] });
    const advance = async () => {
      await op.publish();
      await op.await_gate();
      await op.judge_gate();
      await op.merge();
    };
    await expect(advance()).rejects.toThrow("cut before receipt");
    outcome.mockRestore();
    expect(c.store.get("active")).toBeNull();
    const report = await runTarget(
      { ...c, end: 1 },
      { tokens: 0, tokenBudget: 1, completed: 0, common: c.store },
    );
    expect(report.numbers.merged).toBe(1);
    expect((await batch()).state).toBe("merged");
    const effects = readJson<Record<string, string[]>>(join(c.state, "effects.json"));
    for (const key of ["runs", "pushes", "opens", "merges"]) expect(effects[key]).toHaveLength(1);
    expect(c.store.pending()).toEqual([]);
  },
  15000,
);
it("finishes an active unavailable attempt after expiry instead of replaying the pause forever", async () => {
  const { c, active, batch } = await setup();
  c.store.put("active", active);
  const run = vi
    .spyOn(c.typist, "run")
    .mockResolvedValueOnce({ kind: "unavailable", tokensUsed: 1 });
  const data = await runTarget(
    { ...c, end: 1 },
    { tokens: 0, tokenBudget: 1, completed: 0, common: c.store },
  );
  expect(data.endReason).toBe("shift_end");
  expect(run).toHaveBeenCalledTimes(2);
  expect((await batch()).state).toBe("merged");
}, 15000);
it("recovers an ambiguous write after the deadline rather than cancelling the step", async () => {
  const now = vi.spyOn(Date, "now");
  const { c, active, batch } = await setup();
  const merge = c.forge.merge;
  const put = vi.spyOn(c.forge, "merge").mockImplementationOnce(async (...args) => {
    await merge(...args);
    now.mockReturnValue(c.end + 1);
    throw new Outage("connection closed");
  });
  const data = await runTarget(c, { tokens: 0, tokenBudget: 100, completed: 0, common: c.store });
  expect(data.endReason).toBe("shift_end");
  expect(put).toHaveBeenCalledOnce();
  expect(await batch()).toMatchObject({ batchId: active.batchId, state: "merged" });
  expect(c.store.pending()).toEqual([]);
}, 15000);
it("finishes a gate across the deadline and parks an expired wait as timeout", async () => {
  const { c, batch } = await setup();
  const gate = vi.spyOn(c.qualityGate, "gate").mockImplementation(async () => {
    vi.spyOn(Date, "now").mockReturnValue(c.end + 1);
    return { status: "blind", issues: [] };
  });
  const result = await runTarget(c, { tokens: 0, tokenBudget: 100, completed: 0, common: c.store });
  expect(gate).toHaveBeenCalledOnce();
  expect(result.endReason).toBe("shift_end");
  expect(await batch()).toMatchObject({ state: "parked", note: "Quality gate timed out" });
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
  const model = scriptedModel({
    id: "fail-review",
    turns: [
      {
        toolCalls: [
          {
            id: "one",
            name: "pick_batch",
            arguments: { batchId: active.batchId, brief: "do this one" },
          },
        ],
      },
      "approve",
      "approve",
    ],
  });
  expect(await workflowRun(c, active, model)).toBe(true);
  expect(model.calls).toBe(3);
  expect(active.retry?.feedback).toBe(active.retry?.reasons.join("\n"));
  expect(await c.journal.list()).toContainEqual(
    expect.objectContaining({ step: "review", outcome: "fallback" }),
  );
  const brief = readFileSync(join(c.state, `${active.batchId}-2.txt`), "utf8");
  expect(brief).toContain(`Base moved to ${"b".repeat(40)}`);
  expect(brief).toContain("+def double(x: int) -> int:");
  expect(merge).toHaveBeenCalledTimes(2);
  expect((await batch()).pullRequest).toMatchObject({ number: 1, state: "merged" });
}, 15000);
