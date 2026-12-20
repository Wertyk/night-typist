import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import {
  type AgentWorkflowCheckpoint,
  AgentWorkflowRunner,
  createOmega,
  defineWorkflow,
  tool,
  toolStep,
  workflowEdge,
  workflowLoopEdge,
} from "@future-agi/omega-core";
import { atomicWrite, readJson } from "@night-typist/adapters";
import { MAX_ATTEMPTS } from "@night-typist/domain";
import { type Active, actions } from "./actions.ts";
import { type Crew, shiftEvent } from "./crew.ts";

type Step = keyof ReturnType<typeof actions>;
const routes: Record<Step, Step[]> = {
  dispatch: ["claim"],
  claim: ["annotate"],
  annotate: ["certify", "judge"],
  certify: ["judge", "park"],
  judge: ["publish", "review", "park"],
  publish: ["await_gate", "record"],
  await_gate: ["judge_gate", "record"],
  judge_gate: ["merge", "review", "park"],
  merge: ["record", "review", "park"],
  review: ["park"],
  park: ["record"],
  record: [],
};
const ids = Object.keys(routes) as Step[];
const condition = (equals: string) => ({ path: "output.content.next", equals });
const workflow = defineWorkflow({
  id: "night-typist",
  name: "One batch",
  steps: ids.map((id) => toolStep(id, id, { arguments: {} })),
  edges: [
    ...ids.flatMap((id) =>
      routes[id].map((next) => workflowEdge(id, next, { condition: condition(next) })),
    ),
    workflowLoopEdge("review", "claim", { until: condition("park"), maxPasses: MAX_ATTEMPTS }),
  ],
}).workflow;

function checkpoint(path: string, active: Active) {
  const value = readJson<AgentWorkflowCheckpoint>(path);
  if (
    value.state.input !== active.id ||
    !value.graphFingerprint ||
    !Array.isArray(value.nextNodeIds)
  )
    throw new Error("Unusable checkpoint");
  return value;
}
export async function workflowRun(c: Crew, active: Active) {
  const file = join(c.state, "checkpoint.json");
  let started = false;
  let step: Step = "dispatch";
  // A store write is the receipt boundary for steps without a forge effect.
  // Publication and merge have earlier hooks inside the local remote itself.
  const ops = actions(
    {
      ...c,
      store: {
        ...c.store,
        async save(batch) {
          if (!["publish", "merge"].includes(step)) c.inject(`${step}:during`);
          return c.store.save(batch);
        },
      },
    },
    active,
  );
  let failure: unknown;
  const tools = ids.map((name) =>
    tool({
      name,
      description: name,
      inputSchema: {},
      execute: async () => {
        step = name;
        started = true;
        c.inject(`${name}:before`);
        try {
          const next = await ops[name]();
          c.inject(`${name}:after`);
          return { next };
        } catch (error) {
          failure = error;
          throw error;
        }
      },
    }),
  );
  const app = createOmega({ tools });
  const runner = new AgentWorkflowRunner({
    runtime: app.runtime,
    onEvent: (e) => {
      if (e.kind === "workflow.checkpointed")
        atomicWrite(file, JSON.stringify(e.checkpoint), () => {
          if (existsSync(file)) c.inject("checkpoint:during");
        });
    },
  });
  const input = { input: active.id, drain: c.signal };
  async function run() {
    if (existsSync(file)) {
      try {
        const saved = checkpoint(file, active);
        const resumed = await runner.resume(workflow, input, { checkpoint: saved });
        if (started || resumed.status !== "failed") return resumed;
      } catch (error) {
        if (started) throw error;
      }
      renameSync(file, `${file}.bad-${Date.now()}`);
      await c.journal.append(
        shiftEvent("resume", "checkpoint_set_aside", { batch: active.batchId }),
      );
    }
    return runner.run(workflow, input);
  }
  const result = await run();
  if (c.signal.aborted && result.status !== "succeeded") return false;
  if (failure) throw failure;
  if (result.status !== "succeeded")
    throw new Error(result.steps.at(-1)?.error ?? "Workflow failed");
  return true;
}
