import { effectKey, transition } from "@night-typist/domain";
import { onceOnly } from "./once-only.ts";
import type {
  BatchStore,
  Branch,
  EffectLedger,
  Forge,
  Journal,
  PullRequest,
  StoredBatch,
} from "./ports.ts";
import type { Result } from "./result.ts";
import { failure, success } from "./result.ts";

export type PublishBatchDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly ledger: EffectLedger;
  readonly journal: Journal;
};

export type PublishBatchValue = {
  readonly batch: StoredBatch;
  readonly pullRequest: PullRequest;
  readonly branch: Branch;
  /** True when a human had closed the pull request and the batch was parked instead. */
  readonly parked: boolean;
};

function branchName(batchId: string): string {
  return `nt/${batchId}`;
}

function key(batchId: string, sha: string, action: "push" | "open_pr"): Result<string> {
  const result = effectKey({ batchId, sha, action });
  return result.ok ? success(result.value) : failure(result.error.code, result.error.message);
}

export async function publishBatch(
  deps: PublishBatchDeps,
  batchId: string,
): Promise<Result<PublishBatchValue>> {
  const batch = await deps.store.load(batchId);
  if (!batch) return failure("unknown_batch", `No batch ${batchId}`);
  const publishable = transition(batch.state, "published");
  if (!publishable.ok) {
    return failure("illegal_transition", `Publish needs a certified batch, not ${batch.state}`);
  }
  const attempt = batch.attempts.at(-1);
  const certificate = attempt?.certificate;
  const headSha = attempt?.headSha;

  // Publish refuses a commit without a certified certificate for exactly that commit.
  if (!headSha || !certificate || certificate.verdict !== "certified") {
    return failure("not_certified", `Batch ${batchId} has no certified certificate`);
  }
  if (certificate.headSha !== headSha) {
    return failure("wrong_commit", "Certificate belongs to a different commit than the batch");
  }

  const baseSha = attempt.baseSha;
  const branch = branchName(batchId);

  // A pull request that a human closed is respected: park the batch, do not open another one.
  const existing = await deps.forge.findPullRequest(branch);
  if (existing?.state === "closed") {
    const parked = await parkClosed(deps, batch, existing);
    return success({
      batch: parked,
      pullRequest: existing,
      branch: { name: branch, headSha },
      parked: true,
    });
  }

  const run = onceOnly(deps.ledger);

  // A push is keyed by the head commit, so a second attempt pushes its own new commit.
  const pushKey = key(batchId, headSha, "push");
  if (!pushKey.ok) return pushKey;
  const pushed = await run(pushKey.value, {
    lookup: async () => {
      const found = await deps.forge.findBranch(branch);
      return found && found.headSha === headSha
        ? { kind: "happened", receipt: found }
        : { kind: "not_happened" };
    },
    act: async () => deps.forge.push(branch, headSha),
  });
  if (!pushed.ok) return pushed;

  // Opening a pull request is keyed by the base commit, so a retry reuses the same pull request.
  const openKey = key(batchId, baseSha, "open_pr");
  if (!openKey.ok) return openKey;
  const pr = await run(openKey.value, {
    lookup: async () => {
      const found = await deps.forge.findPullRequest(branch);
      return found ? { kind: "happened", receipt: found } : { kind: "not_happened" };
    },
    act: async () => deps.forge.openPullRequest(branch, baseSha, headSha),
  });
  if (!pr.ok) return pr;

  const published: StoredBatch = { ...batch, state: "published", pullRequest: pr.value.receipt };
  await deps.store.save(published);
  await deps.journal.append({
    type: "batch",
    batch: batchId,
    attempt: attempt.number,
    step: "publish",
    outcome: "published",
    evidence: {
      pullRequest: pr.value.receipt.url,
      headSha,
      baseSha,
    },
  });

  return success({
    batch: published,
    pullRequest: pr.value.receipt,
    branch: pushed.value.receipt,
    parked: false,
  });
}

async function parkClosed(
  deps: PublishBatchDeps,
  batch: StoredBatch,
  pullRequest: PullRequest,
): Promise<StoredBatch> {
  const parked: StoredBatch = { ...batch, state: "parked", note: "pull_request_closed" };
  await deps.store.save(parked);
  await deps.journal.append({
    type: "batch",
    batch: batch.batchId,
    attempt: batch.attempts.at(-1)?.number ?? null,
    step: "publish",
    outcome: "parked",
    evidence: { pullRequest: pullRequest.url, reason: "pull_request_closed" },
  });
  return parked;
}
