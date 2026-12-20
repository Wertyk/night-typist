import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { git, processInspectionEnv, sqliteState } from "@night-typist/adapters";
import { beforeAll, describe, expect, it, onTestFinished } from "vitest";

const steps = [
  "facts",
  "dispatch",
  "dispatch_fallback",
  "claim",
  "annotate",
  "certify",
  "judge",
  "publish",
  "await_gate",
  "judge_gate",
  "merge",
  "review_facts",
  "review",
  "review_fallback",
  "feedback",
  "park",
  "record",
];
const matrix = steps.flatMap((step) =>
  ["before", "during", "after"].map((point) => `${step}:${point}`),
);
function fixture(two = false) {
  const root = mkdtempSync(join(tmpdir(), "night-matrix-"));
  const state = join(root, ".local", "matrix", "boltons");
  const config = join(root, "config.json");
  const settings = JSON.parse(readFileSync(resolve("shifts/boltons.json"), "utf8"));
  if (two) settings.targets.push({ ...settings.targets[0], name: "other" });
  writeFileSync(config, JSON.stringify(settings));
  const output = join(root, "runs", "matrix");
  const read = (file: string) => readFileSync(file, "utf8");
  function run(crash: string, drain?: NodeJS.Signals) {
    const child = spawn(
      process.execPath,
      [
        resolve("apps/night-shift/src/cli.ts"),
        "start",
        "--local",
        "--config",
        config,
        "--shift",
        "matrix",
      ],
      {
        cwd: root,
        env: {
          ...processInspectionEnv(),
          PATH: process.env.PATH,
          HOME: root,
          NIGHT_TYPIST_CRASH_AT: crash,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    if (drain) {
      const timer = setInterval(() => {
        if (!existsSync(join(state, "checkpoint.json"))) return;
        clearInterval(timer);
        child.kill(drain);
      }, 10);
      child.once("exit", () => clearInterval(timer));
    }
    let out = "",
      err = "";
    child.stdout.on("data", (data) => (out += data));
    child.stderr.on("data", (data) => (err += data));
    return new Promise<string | null>((done, fail) => {
      child.on("error", fail);
      child.on("close", (code, signal) => {
        if (code || !out.split("\n")[0]?.includes("recorded"))
          return fail(new Error(`${code}: ${out}\n${err}`));
        if (err.includes("OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT")) return fail(new Error(err));
        done(signal);
      });
    });
  }
  function result() {
    const { pushes, opens, merges, runs } = JSON.parse(read(join(state, "effects.json"))) as Record<
      "pushes" | "opens" | "merges" | "runs",
      string[]
    >;
    const records = read(join(output, "events.jsonl"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((e) => e.step === "record")
      .map((e) => [e.batch, e.attempt, e.outcome]);
    expect(readdirSync(join(state, "trees"))).toEqual([]);
    expect(read(join(output, "ledger.md"))).toContain("Merged: 2");
    for (const page of ["report.md", "report.html"])
      expect(read(join(output, page))).toContain("2 merged pull requests");
    return { pushes, opens, merges, runs, records };
  }
  return {
    root,
    config,
    state,
    output,
    read,
    run,
    result,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}
function night() {
  const f = fixture();
  onTestFinished(f.cleanup);
  return f;
}
let control: ReturnType<ReturnType<typeof fixture>["result"]>;
beforeAll(async () => {
  const f = fixture();
  try {
    expect(await f.run("")).toBeNull();
    control = f.result();
    expect(control.records.map(([, attempt, outcome]) => [attempt, outcome])).toEqual([
      [1, "merged"],
      [2, "merged"],
      [1, "parked"],
      [3, "parked"],
    ]);
    expect(control.opens).toEqual(control.merges);
    expect(new Set(control.merges).size).toBe(2);
    expect(control.merges).toHaveLength(2);
    expect(control.pushes).toHaveLength(3);
    expect(control.runs).toHaveLength(8);
    expect(f.read(join(f.output, "night-shift.log"))).toContain("unavailable");
  } finally {
    f.cleanup();
  }
}, 60000);

describe("actual SIGKILL and cold start", () => {
  it.concurrent.for([
    ...matrix,
    "checkpoint:during",
    "open_pr:during",
    "push:during",
    "base:during",
    "ambiguous:during",
    "journal:during",
  ])("reconciles %s exactly once", { timeout: 90000 }, async (point, ctx) => {
    const f = fixture();
    ctx.onTestFinished(f.cleanup);
    expect(await f.run(point)).toBe("SIGKILL");
    if (point === "checkpoint:during") {
      const path = join(f.state, "checkpoint.json");
      expect(JSON.parse(f.read(path)).nextNodeIds).toEqual(["dispatch"]);
      expect(JSON.parse(f.read(`${path}.tmp`)).nextNodeIds).toEqual(["claim"]);
    }
    expect(await f.run(point)).toBeNull(); // the same hook is armed but must not fire twice
    expect(f.result()).toEqual(control);
    const report = f.read(join(f.output, "ledger.md"));
    expect(report).toContain("resumed");
    expect(report).not.toContain("checkpoint_set_aside");
  });
  function expire(state: string) {
    const common = sqliteState(join(state, ".."));
    common.put("deadline", 1);
    common.close();
  }
  it.each(["merge:before", "merge:during", "open_pr:during", "await_gate:before"])(
    "deadline: drains %s but does not start the next batch",
    async (point) => {
      const f = night();
      expect(await f.run(point)).toBe("SIGKILL");
      expire(f.state);
      expect(await f.run("")).toBeNull();
      const store = sqliteState(f.state);
      try {
        expect(store.get("active")).toBeNull();
        expect(store.pending()).toEqual([]);
        expect((await store.list()).map((b) => b.state)).toEqual([
          "merged",
          "planned",
          "planned",
          "planned",
        ]);
      } finally {
        store.close();
      }
      const ledger = f.read(join(f.output, "ledger.md"));
      expect(ledger).toContain("Merged: 1");
      expect(ledger).toContain("Shift ended: shift_end");
      const page = f.read(join(f.output, "report.md"));
      expect(page).toContain("1 merged pull request");
      expect(page).toContain("Time was up");
      expect(JSON.parse(f.read(join(f.state, "effects.json"))).merges).toHaveLength(1);
    },
    30000,
  );
  it("afterbase: a later base commit does not hide an unreceipted merge", async () => {
    const f = night();
    expect(await f.run("base:during")).toBe("SIGKILL");
    const repo = join(f.state, "remote.git");
    const merged = await git(repo, "rev-parse", "master");
    const tree = await git(repo, "rev-parse", "master^{tree}");
    const later = await git(
      repo,
      "-c",
      "user.name=test",
      "-c",
      "user.email=x@y",
      "commit-tree",
      tree,
      "-p",
      merged,
      "-m",
      "later",
    );
    await git(repo, "update-ref", "refs/heads/master", later, merged);
    expect(await f.run("")).toBeNull();
    expect(f.result()).toEqual(control);
    expect(Object.values(JSON.parse(f.read(join(f.state, "effects.json"))).prs)[0]).toMatchObject({
      mergeReceipt: merged,
    });
  }, 30000);
  it("drains a deferred first target and a second target's orphan ledger intent after expiry", async () => {
    const f = fixture(true);
    onTestFinished(f.cleanup);
    const settings = JSON.parse(f.read(f.config));
    const slow = join(f.root, "slow.json");
    writeFileSync(
      slow,
      JSON.stringify([{ name: "double", edits: ["int"], verdicts: ["certified"], blind: 2 }]),
    );
    settings.targets[0].recordings = slow;
    writeFileSync(f.config, JSON.stringify(settings));
    expect(await f.run("other/merge:during")).toBe("SIGKILL");
    expire(f.state);
    const other = join(f.state, "../other");
    const missing = sqliteState(other);
    missing.put("active", null);
    missing.close();
    rmSync(join(other, "checkpoint.json"));
    expect(await f.run("")).toBeNull();
    for (const dir of [f.state, other]) {
      const s = sqliteState(dir);
      try {
        expect((await s.list())[0]?.state).toBe("merged");
        expect(s.pending()).toEqual([]);
        expect(s.get("active")).toBeNull();
      } finally {
        s.close();
      }
      const effects = JSON.parse(f.read(join(dir, "effects.json")));
      for (const field of ["runs", "opens", "merges", "pushes"])
        expect(effects[field]).toHaveLength(1);
    }
    expect(f.read(join(f.output, "ledger.md"))).toContain("Merged: 2");
    expect(f.read(join(f.output, "report.md"))).toContain("2 merged pull requests");
  }, 30000);
  it.each(["SIGTERM", "SIGINT"] as const)(
    "drains on %s and resumes without losing a step",
    async (signal) => {
      const f = night();
      expect(await f.run("", signal)).toBeNull();
      expect(f.read(join(f.output, "ledger.md"))).toContain("interrupted");
      expect(readdirSync(join(f.state, "trees"))).toEqual([]);
      expect(await f.run("")).toBeNull();
      expect(f.result()).toEqual(control);
    },
    60000,
  );
  it("resumes the second library without repeating the first library's identical batches", async () => {
    const f = fixture(true);
    onTestFinished(f.cleanup);
    expect(await f.run("other/merge:during")).toBe("SIGKILL");
    expect(await f.run("other/merge:during")).toBeNull();
    const resumed = f
      .read(join(f.output, "events.jsonl"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((e) => e.step === "resume")
      .map((e) => e.evidence.target);
    expect(resumed).toEqual(["other", "boltons"]);
    for (const path of [f.state, join(f.state, "../other")])
      expect(JSON.parse(f.read(join(path, "effects.json")))).toMatchObject({
        opens: control.opens,
        merges: control.merges,
        pushes: control.pushes,
        runs: control.runs,
      });
    expect(f.read(join(f.output, "ledger.md"))).toContain("Merged: 4");
  }, 60000);
  it("finishes a published batch before revisiting a deferred gate, then follows configured order", async () => {
    const f = fixture(true);
    onTestFinished(f.cleanup);
    const settings = JSON.parse(f.read(f.config));
    const answer = { name: "double", edits: ["int"], verdicts: ["certified"] };
    const fast = join(f.root, "one.json");
    const slow = join(f.root, "deferred.json");
    writeFileSync(fast, JSON.stringify([answer]));
    writeFileSync(slow, JSON.stringify([{ ...answer, blind: 2 }]));
    settings.targets[0].recordings = slow;
    settings.targets[1].recordings = fast;
    settings.targets.push({ ...settings.targets[1], name: "last" });
    writeFileSync(f.config, JSON.stringify(settings));
    expect(await f.run("other/publish:after")).toBe("SIGKILL");
    expect(await f.run("")).toBeNull();
    const recorded = f
      .read(join(f.output, "events.jsonl"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((e) => e.step === "record")
      .map((e) => e.evidence.target);
    expect(recorded).toEqual(["other", "boltons", "last"]);
    const report = f.read(join(f.output, "ledger.md"));
    expect(report).toContain("Merged: 3");
    expect(report).toContain("Tokens used: 30");
    expect(report.indexOf("## boltons")).toBeLessThan(report.indexOf("## other"));
  }, 60000);
  it("counts prior libraries toward the budget and report when resuming the second one first", async () => {
    const f = fixture(true);
    onTestFinished(f.cleanup);
    const settings = JSON.parse(f.read(f.config));
    const small = join(f.root, "one.json");
    writeFileSync(
      small,
      JSON.stringify([{ name: "double", edits: ["int"], verdicts: ["certified"] }]),
    );
    settings.targets[0].recordings = small;
    settings.tokenBudget = 20;
    writeFileSync(f.config, JSON.stringify(settings));
    expect(await f.run("other/publish:after")).toBe("SIGKILL");
    expect(await f.run("")).toBeNull();
    const report = f.read(join(f.output, "ledger.md"));
    for (const text of ["Merged: 2", "Tokens used: 20", "Shift ended: token_budget"])
      expect(report).toContain(text);
    expect(report).not.toContain("Not started");
    const effects = JSON.parse(f.read(join(f.state, "../other/effects.json")));
    for (const key of ["runs", "opens", "merges"]) expect(effects[key]).toHaveLength(1);
  }, 60000);
  it("recovers crashes after close and reopen without a second redelivery or waiting event", async () => {
    const f = night();
    const recordings = join(f.root, "recordings.json");
    const settings = JSON.parse(f.read(f.config));
    settings.targets[0].recordings = recordings;
    writeFileSync(f.config, JSON.stringify(settings));
    writeFileSync(
      recordings,
      JSON.stringify([{ name: "double", edits: ["int"], verdicts: ["certified"], blind: 1 }]),
    );
    for (const point of ["close_pr:during", "reopen_pr:during"])
      expect(await f.run(point)).toBe("SIGKILL");
    expect(await f.run("")).toBeNull();
    const effects = JSON.parse(f.read(join(f.state, "effects.json")));
    for (const key of ["runs", "opens", "pushes", "closes", "reopens", "merges"])
      expect(effects[key]).toHaveLength(1);
    expect(f.read(join(f.output, "night-shift.log")).match(/await_gate .*waiting/g)).toHaveLength(
      1,
    );
  }, 60000);
  it("survives two lost receipts in a single batch", async () => {
    const f = night();
    for (const point of ["annotate:during", "merge:during"])
      expect(await f.run(point)).toBe("SIGKILL");
    expect(await f.run("")).toBeNull();
    expect(f.result()).toEqual(control);
  }, 60000);
  it.each(["{", JSON.stringify({ graphFingerprint: "obsolete" })])(
    "quarantines an unusable checkpoint %s during a retry",
    async (bad) => {
      const f = night();
      expect(await f.run("review:after")).toBe("SIGKILL");
      writeFileSync(join(f.state, "checkpoint.json"), bad);
      expect(await f.run("")).toBeNull();
      expect(readdirSync(f.state).some((p) => p.startsWith("checkpoint.json.bad-"))).toBe(true);
      expect(f.result()).toEqual(control);
    },
    60000,
  );
  it("stops the live orphan before recreating the same attempt in a different tree", async () => {
    const f = night();
    expect(await f.run("typist:during")).toBe("SIGKILL");
    const { pid, path } = JSON.parse(f.read(join(f.state, "orphan.json")));
    expect(existsSync(join(path, "writing"))).toBe(true);
    process.kill(pid, 0);
    expect(await f.run("")).toBeNull();
    expect(() => process.kill(pid, 0)).toThrow();
    expect(existsSync(path)).toBe(false);
    expect(f.result()).toEqual(control);
  }, 60000);
});
