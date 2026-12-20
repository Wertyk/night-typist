import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import {
  type AgentWorkflowCheckpoint,
  AgentWorkflowRunner,
  agentStep,
  createOmega,
  defineWorkflow,
  FileOmegaDurableTaskJournalStore,
  type ModelProvider,
  tool,
  toolStep,
  workflowEdge,
  workflowLoopEdge,
} from "@future-agi/omega-core";
import { atomicWrite, readJson } from "@night-typist/adapters";
import { MAX_ATTEMPTS } from "@night-typist/domain";
import { type Active, actions } from "./actions.ts";
import { workflowAgents } from "./agents.ts";
import { type Crew, shiftEvent } from "./crew.ts";

type Step = keyof ReturnType<typeof actions>;
const routes: Record<Step, (Step | "dispatch" | "review")[]> = {
  facts: ["dispatch", "record"],
  dispatch_fallback: ["claim"],
  claim: ["annotate"],
  annotate: ["certify", "judge"],
  certify: ["judge", "park"],
  judge: ["publish", "review_facts", "park"],
  publish: ["await_gate", "record"],
  await_gate: ["judge_gate", "record"],
  judge_gate: ["merge", "review_facts", "park"],
  merge: ["record", "review_facts", "park"],
  review_facts: ["review"],
  review_fallback: ["feedback"],
  feedback: ["park"],
  park: ["record"],
  record: [],
};
const ids = Object.keys(routes) as Step[];
const condition = (equals: string) => ({ path: "output.content.next", equals });
function graph({ dispatcher, reviewer }: ReturnType<typeof workflowAgents>) {
  const retry = { maxAttempts: 2 };
  return defineWorkflow({
    id: "night-typist",
    name: "One batch",
    steps: [
      ...ids.map((id) => toolStep(id, id, { arguments: {} })),
      agentStep("dispatch", dispatcher, { inputFrom: "nodes.facts.content.data", retry }),
      agentStep("review", reviewer, { inputFrom: "nodes.review_facts.content.data", retry }),
    ],
    edges: [
      ...ids.flatMap((id) =>
        routes[id].map((next) => workflowEdge(id, next, { condition: condition(next) })),
      ),
      workflowEdge("dispatch", "claim"),
      workflowEdge("dispatch", "dispatch_fallback", { kind: "error" }),
      workflowEdge("review", "feedback"),
      workflowEdge("review", "review_fallback", { kind: "error" }),
      workflowLoopEdge("feedback", "claim", { until: condition("park"), maxPasses: MAX_ATTEMPTS }),
    ],
  });
}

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
export async function workflowRun(c: Crew, active: Active, model?: ModelProvider) {
  const crew = workflowAgents(c, active, model);
  const { workflow, agents } = graph(crew);
  const file = join(c.state, "checkpoint.json");
  let started = false;
  let step: Step = "facts";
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
      annotations: { idempotent: true },
      inputSchema: {},
      execute: async () => {
        step = name;
        started = true;
        c.inject(`${name}:before`);
        try {
          if (crew.blocked()) throw crew.blocked();
          const next = await c.retry(name, ops[name]);
          c.inject(`${name}:after`);
          if (name === "facts") return { next, data: JSON.stringify(active.offers) };
          if (name === "review_facts") return { next, data: JSON.stringify(active.review) };
          return { next };
        } catch (error) {
          failure = error;
          throw error;
        }
      },
    }),
  );
  const journal = {
    runId: active.id,
    store: new FileOmegaDurableTaskJournalStore(join(c.state, "tools", `${active.id}.json`)),
  };
  const app = createOmega({ tools, agents, providers: [crew.model], maxTurns: 2, journal });
  const runner = new AgentWorkflowRunner({
    runtime: app.runtime,
    agents: [crew.dispatcher.spec, crew.reviewer.spec],
    stepHooks: {
      // The reviewer may give exactly the same answer on two different passes.
      agentRunOptions: ({ node }) => ({
        strictToolAllowlist: true,
        journal: { ...journal, epochId: `${node.id}/${active.attempt}` },
      }),
      beforeNode({ node }) {
        c.observer?.begin(node.id, active.batchId, active.attempt);
        if (node.kind !== "agent") return;
        started = true;
        c.inject(`${node.id}:before`);
        if (crew.answered(node.id)) return { output: { content: "Recorded" } };
      },
      afterNode({ node }) {
        if (node.kind === "agent") c.inject(`${node.id}:after`);
        if (node.id === "annotate") c.inject("journal:during");
      },
    },
    onEvent: (e) => {
      if (e.kind === "workflow.checkpointed" && !failure && !crew.blocked()) {
        atomicWrite(file, JSON.stringify(e.checkpoint), () => {
          if (existsSync(file)) c.inject("checkpoint:during");
        });
        c.observer?.checkpoint();
      }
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
