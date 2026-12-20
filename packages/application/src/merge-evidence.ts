import { checksPassed, effectKey } from "@night-typist/domain";
import { saveStep } from "./batch-step.ts";
import type { MergeBatchDeps } from "./merge-batch.ts";
import type { AttemptRecord, Journal, MergeResult, PullRequest, StoredBatch } from "./ports.ts";
import { withPullRequest } from "./pull-request.ts";

export function mergeReceipt(confirmed: PullRequest): MergeResult {
  const { tree, verification, parent } = confirmed;
  return {
    receipt: confirmed.mergeReceipt ?? "already merged",
    decision: { kind: "merge" },
    ...(tree ? { tree } : {}),
    ...(verification ? { verification } : {}),
    ...(parent ? { parent } : {}),
  };
}

export async function recoverMerge(
  deps: MergeBatchDeps,
  batch: StoredBatch,
  attempt: AttemptRecord,
  found: PullRequest,
) {
  const confirmed = await inspectMerge(deps, batch, found);
  if (batch.state === "merged" && confirmed.tree === "unverified") return batch;
  await reportMerge(deps.journal, batch, confirmed);
  const merge = mergeReceipt(confirmed);
  const updated = withPullRequest(batch, confirmed);
  return saveStep(
    deps,
    { ...updated, decision: merge.decision },
    { ...attempt, merge },
    "merge",
    "recovered",
    { headSha: found.headSha, pullRequest: found.url, tree: confirmed.tree ?? "" },
  );
}

export async function inspectMerge(
  deps: MergeBatchDeps,
  batch: StoredBatch,
  pr: PullRequest,
): Promise<PullRequest> {
  const merge = pr.mergeReceipt;
  if (
    !merge ||
    (pr.tree && pr.tree !== "unverified") ||
    pr.headSha !== batch.attempts.at(-1)?.certificate?.headSha
  )
    return pr;
  const confirmed = await compareTrees(deps, batch, pr, merge);
  const key = effectKey({ batchId: batch.batchId, sha: pr.headSha, action: "merge" });
  if (key.ok && confirmed.tree !== pr.tree)
    await deps.ledger.recordMergeEvidence(key.value, confirmed);
  return confirmed;
}

async function compareTrees(
  deps: MergeBatchDeps,
  batch: StoredBatch,
  pr: PullRequest,
  merge: string,
): Promise<PullRequest> {
  const compared = await deps.workbench.mergeTree(pr.headSha, merge);
  if (!compared) return { ...pr, tree: "unverified" };
  if (compared.same) return { ...pr, tree: "certified" };
  const { parent, worktree } = compared;
  const verification = await deps.witness
    .certify(worktree, batch.file, merge)
    .catch(() => "witness_error" as const);
  return { ...pr, tree: "moved", parent, verification };
}

export async function recheckMerge(deps: MergeBatchDeps, batch: StoredBatch) {
  const attempt = batch.attempts.at(-1);
  if (!attempt || batch.state !== "merged" || batch.pullRequest?.tree !== "unverified")
    return batch;
  return recoverMerge(deps, batch, attempt, batch.pullRequest);
}

export function unsafeMerge({ pullRequest: pr, file }: StoredBatch) {
  if (pr?.tree !== "moved") return false;
  const cert = pr.verification;
  return (
    !cert ||
    cert === "witness_error" ||
    cert.verdict !== "certified" ||
    !checksPassed(cert) ||
    cert.headSha !== pr.mergeReceipt ||
    cert.baseSha !== pr.parent ||
    cert.file !== file
  );
}

function mergeDetail(batch: StoredBatch, pr: PullRequest) {
  if (pr.tree === "unverified") return "Merge tree comparison pending";
  return unsafeMerge({ ...batch, pullRequest: pr })
    ? "Library stopped: merge could not be certified"
    : "Merge certified against its parent";
}

export async function reportMerge(journal: Journal, batch: StoredBatch, pr: PullRequest) {
  if (!pr.tree || pr.tree === "certified") return;
  const outcome = pr.tree === "moved" ? "merged_on_moved_base" : "merge_tree_unverified";
  const merge = pr.mergeReceipt ?? "";
  if ((await journal.list()).some((e) => e.outcome === outcome && e.evidence.merge === merge))
    return;
  const verdict = typeof pr.verification === "object" ? pr.verification.verdict : pr.verification;
  await journal.append({
    type: "error",
    step: "merge",
    outcome,
    batch: batch.batchId,
    attempt: batch.attempts.length,
    evidence: {
      batch: batch.batchId,
      pullRequest: pr.url,
      headSha: pr.headSha,
      merge,
      parent: pr.parent ?? "",
      witness: verdict ?? "unverified",
      detail: mergeDetail(batch, pr),
    },
  });
}
