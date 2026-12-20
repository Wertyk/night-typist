import { effectKey, mayMerge, retryOrHuman, transition } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import { inspectMerge, mergeReceipt, reportMerge } from "./merge-evidence.ts";
import { type LookupResult, onceOnly } from "./once-only.ts";
import type {
  AttemptRef,
  BaseMoved,
  BatchStore,
  EffectLedger,
  Forge,
  Journal,
  MergeResult,
  PullRequest,
  StoredBatch,
  WitnessBench,
  Workbench,
} from "./ports.ts";
import { withPullRequest } from "./pull-request.ts";
import { failure, type Result, success } from "./result.ts";

export type MergeBatchDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly ledger: EffectLedger;
  readonly journal: Journal;
  readonly workbench: Workbench;
  readonly witness: WitnessBench;
};

export type MergeBatchValue = MergeResult & { readonly batch: StoredBatch };

async function lookupMerge(
  deps: MergeBatchDeps,
  batch: StoredBatch,
  pr: PullRequest,
  pending: boolean,
): Promise<LookupResult<PullRequest>> {
  const found = await deps.forge.findPullRequest(`nt/${batch.batchId}`, pending ? pr : undefined);
  if (found?.number !== pr.number) return { kind: "unknown" };
  // Our own merge moves the base. Recover its receipt before testing the base.
  if (found.state === "merged") return { kind: "happened", receipt: found };
  if (found.state === "closed")
    return { kind: "blocked", error: { code: "closed", message: "pull_request_closed" } };
  if (found.headSha !== pr.headSha)
    return {
      kind: "blocked",
      error: { code: "wrong_commit", message: "Pull request head changed" },
    };
  return { kind: "not_happened" };
}

async function mergeAtBase(
  forge: Forge,
  pr: PullRequest,
  baseSha: string,
): Promise<PullRequest | BaseMoved> {
  const base = await forge.headOfBaseBranch();
  if (base !== baseSha) return { state: "base_moved", baseSha: base };
  const receipt = await forge.merge(pr, pr.headSha, baseSha);
  return typeof receipt === "string"
    ? { ...pr, state: "merged", mergedBy: "crew", mergeReceipt: receipt }
    : receipt;
}

function mergeResult(confirmed: PullRequest | BaseMoved, attempt: number): MergeResult {
  if (confirmed.state === "base_moved") {
    return {
      receipt: null,
      decision: retryOrHuman([`Base moved to ${confirmed.baseSha}`], attempt),
    };
  }
  if (confirmed.state === "closed") {
    return { receipt: null, decision: { kind: "human", reason: "pull_request_closed" } };
  }
  return mergeReceipt(confirmed);
}

async function tryMerge(
  deps: MergeBatchDeps,
  batch: StoredBatch,
  pr: PullRequest,
  baseSha: string,
): Promise<Result<PullRequest | BaseMoved>> {
  const key = effectKey({ batchId: batch.batchId, sha: pr.headSha, action: "merge" });
  if (!key.ok) return key;
  const merged = await onceOnly(deps.ledger)<PullRequest | BaseMoved>(key.value, {
    lookup: (pending) => lookupMerge(deps, batch, pr, pending),
    // Persist the outside receipt before any fallible post-merge fetch.
    act: () => mergeAtBase(deps.forge, pr, baseSha),
  });
  if (merged.ok) return success(merged.value.receipt);
  return merged.error.code === "closed" ? success({ ...pr, state: "closed" }) : merged;
}

export async function mergeBatch(
  deps: MergeBatchDeps,
  ref: AttemptRef,
): Promise<Result<MergeBatchValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.merge) return replay(deps.journal, ref, "merge", { batch, ...attempt.merge });
  if (!transition(batch.state, "merged").ok || attempt.decision?.kind !== "merge" || !attempt.gate)
    return illegal(ref);
  const { certificate, headSha, gate } = attempt;
  const pr = batch.pullRequest;
  if (!certificate || !pr || !headSha)
    return failure("missing_evidence", `Missing merge evidence for ${ref.batchId}`);
  if (headSha !== pr.headSha || headSha !== certificate.headSha || !mayMerge(certificate, gate)) {
    return failure("not_mergeable", `Batch ${ref.batchId} is not safe to merge`);
  }
  const result = await tryMerge(deps, batch, pr, certificate.baseSha);
  if (!result.ok) return result;
  let confirmed = result.value;
  if (confirmed.state === "merged") {
    confirmed = await inspectMerge(deps, batch, confirmed);
    await reportMerge(deps.journal, batch, confirmed);
  }
  const updated = confirmed.state === "base_moved" ? batch : withPullRequest(batch, confirmed);
  const merge = mergeResult(confirmed, attempt.number);

  const outcome = updated.state === "published" ? merge.decision.kind : updated.state;
  const saved = await saveStep(
    deps,
    { ...updated, decision: merge.decision },
    { ...attempt, merge },
    "merge",
    outcome,
    { pullRequest: pr.url, headSha, tree: merge.tree ?? "" },
  );
  return success({ batch: saved, ...merge });
}
