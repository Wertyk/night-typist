import { effectKey, type GateResult, type Issue, splitIssues } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import { onceOnly } from "./once-only.ts";
import type {
  AttemptRef,
  BatchStore,
  EffectLedger,
  Forge,
  GateCheck,
  Journal,
  JournalEvent,
  PullRequest,
  QualityGate,
  StoredBatch,
} from "./ports.ts";
import { withPullRequest } from "./pull-request.ts";
import { failure, type Result, success } from "./result.ts";

export type AwaitGateDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly ledger: EffectLedger;
  readonly qualityGate: QualityGate;
  readonly expired?: () => boolean;
  readonly journal: Journal;
};

export type AwaitGateValue = {
  readonly batch: StoredBatch;
  readonly gate: GateResult | null;
};

/** Restore certified work before resuming the checkpoint, even if Omega must replay claim. */
export async function resumeGate(store: BatchStore, ref: AttemptRef) {
  const saved = await store.load(ref.batchId);
  if (saved?.pendingGate?.number !== ref.attempt) return;
  const { pendingGate, ...batch } = saved;
  await store.save({ ...batch, state: "published", attempts: [...batch.attempts, pendingGate] });
}

function verifyPull(pr: PullRequest | null, expected: PullRequest): Result<PullRequest> {
  if (pr?.number !== expected.number)
    return failure("cannot_lookup", "Cannot confirm pull request");
  if (pr.state !== "merged" && pr.headSha !== expected.headSha)
    return failure("wrong_commit", "Pull request head changed");
  return success(pr);
}

// A crash can leave our PR closed. Only finish a close we actually intended;
// a human closure before the intent or after the reopen remains terminal.
async function redeliver(
  deps: AwaitGateDeps,
  batchId: string,
  pr: PullRequest,
): Promise<Result<PullRequest>> {
  const close = effectKey({ batchId, sha: pr.headSha, action: "close_pr" });
  if (!close.ok) return close;
  const reopen = effectKey({ batchId, sha: pr.headSha, action: "reopen_pr" });
  if (!reopen.ok) return reopen;
  if ((await deps.ledger.lookup(reopen.value))?.receipt) return success(pr);
  if (pr.state === "closed" && !(await deps.ledger.lookup(close.value))) return success(pr);
  const run = onceOnly(deps.ledger);
  function change(key: string, observed: PullRequest, state: "closed" | "open") {
    return run<PullRequest>(key, {
      lookup: () =>
        Promise.resolve(
          observed.state === state
            ? { kind: "happened", receipt: observed }
            : { kind: "not_happened" },
        ),
      act: () => deps.forge.setPullRequestState(observed, state),
    });
  }
  const closed = await change(close.value, pr, "closed");
  if (!closed.ok) return closed;
  const observed = verifyPull(closed.value.repeated ? pr : closed.value.receipt, pr);
  if (!observed.ok || observed.value.state === "merged") return observed;
  const opened = await change(reopen.value, observed.value, "open");
  return opened.ok ? verifyPull(opened.value.receipt, pr) : opened;
}

async function confirmedPull(
  deps: AwaitGateDeps,
  batchId: string,
  expected: PullRequest,
  resend: boolean,
): Promise<Result<PullRequest>> {
  const pr = verifyPull(await deps.forge.findPullRequest(`nt/${batchId}`), expected);
  if (!resend || !pr.ok || pr.value.state === "merged") return pr;
  return redeliver(deps, batchId, pr.value);
}

function gateResult(check: GateCheck, headSha: string, baseline: readonly Issue[]): GateResult {
  return {
    status: check.status === "blind" ? "timeout" : check.status,
    headSha,
    ...splitIssues(check.issues, baseline),
    ...(check.feedback ? { feedback: check.feedback } : {}),
  };
}

async function poll(
  deps: AwaitGateDeps,
  ref: AttemptRef,
  published: PullRequest,
  file: string,
  timeoutMs: number,
): Promise<Result<{ pr: PullRequest; gate: GateResult | "blind" | null }>> {
  const { headSha } = published;
  const events = (await deps.journal.list()).filter((e) => e.step === "await_gate");
  const ours = (e: JournalEvent) => e.batch === ref.batchId && e.attempt === ref.attempt;
  const message = (outcome: string): JournalEvent => ({
    type: "batch",
    step: "await_gate",
    outcome,
    batch: ref.batchId,
    attempt: ref.attempt,
    evidence: { headSha, pullRequest: published.url },
  });
  // The journal is scoped to the target, not to an individual PR.
  let retry = events.find((e) => e.outcome === "redeliver");
  const waiting = events.some((e) => ours(e) && e.outcome === "waiting");
  let baseline: readonly Issue[] | undefined;
  let pull = await confirmedPull(deps, ref.batchId, published, !!retry && ours(retry));
  while (pull.ok && pull.value.state === "open") {
    if (!baseline && !waiting) await deps.journal.append(message("waiting"));
    baseline ??= await deps.qualityGate.baselineIssues(file);
    const pr = pull.value;
    const check = await deps.qualityGate.gate(pr, headSha, timeoutMs);
    if (check.status !== "blind" || deps.expired?.())
      return success({ pr, gate: gateResult(check, headSha, baseline) });
    if (retry) {
      // A person could have closed or merged it during the last wait.
      pull = await confirmedPull(deps, ref.batchId, published, false);
      break;
    }
    retry = message("redeliver");
    await deps.journal.append(retry);
    pull = await confirmedPull(deps, ref.batchId, published, true);
  }
  if (!pull.ok) return pull;
  return success({ pr: pull.value, gate: pull.value.state === "open" ? "blind" : null });
}

export async function awaitGate(
  deps: AwaitGateDeps,
  ref: AttemptRef,
  timeoutMs: number,
): Promise<Result<AwaitGateValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.gate !== undefined)
    return replay(deps.journal, ref, "await_gate", { batch, gate: attempt.gate });
  const { headSha } = attempt;
  if (batch.state !== "published" || !headSha) return illegal(ref);
  if (!batch.pullRequest)
    return failure("missing_pull_request", `Batch ${ref.batchId} has no pull request`);
  const result = await poll(deps, ref, { ...batch.pullRequest, headSha }, batch.file, timeoutMs);
  if (!result.ok) return result;
  const { pr, gate } = result.value;
  if (!gate) {
    const updated = withPullRequest(batch, pr);
    const saved = await saveStep(
      deps,
      updated,
      { ...attempt, gate: null },
      "await_gate",
      updated.state,
      { pullRequest: pr.url, headSha: pr.headSha },
    );
    return success({ batch: saved, gate: null });
  }
  if (gate === "blind") {
    const planned: StoredBatch = {
      ...batch,
      state: "planned",
      attempts: batch.attempts.slice(0, -1),
      pendingGate: attempt,
      pullRequest: pr,
    };
    await deps.store.save(planned);
    await deps.journal.append({
      type: "batch",
      batch: ref.batchId,
      attempt: ref.attempt,
      step: "await_gate",
      outcome: "blind",
      evidence: { headSha, pullRequest: pr.url },
    });
    return success({ batch: planned, gate: null });
  }
  const saved = await saveStep(deps, batch, { ...attempt, gate }, "await_gate", gate.status, {
    headSha,
    pullRequest: pr.url,
    newIssues: String(gate.newIssues.length),
  });
  return success({ batch: saved, gate });
}
