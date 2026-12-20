import { effectKey, transition } from "@night-typist/domain";
import { current, illegal, replay, saveStep } from "./batch-step.ts";
import { describeHints } from "./hints.ts";
import { onceOnly } from "./once-only.ts";
import type {
  AttemptRef,
  BatchStore,
  EffectLedger,
  Forge,
  Journal,
  Publication,
  StoredBatch,
} from "./ports.ts";
import { withPullRequest } from "./pull-request.ts";
import { failure, type Result, success } from "./result.ts";

export type PublishBatchDeps = {
  readonly store: BatchStore;
  readonly forge: Forge;
  readonly ledger: EffectLedger;
  readonly journal: Journal;
};

export type PublishBatchValue = Publication & {
  readonly batch: StoredBatch;
  readonly parked: boolean;
};

function result(batch: StoredBatch, publication: Publication): PublishBatchValue {
  return { batch, ...publication, parked: publication.pullRequest.state === "closed" };
}

export async function publishBatch(
  deps: PublishBatchDeps,
  ref: AttemptRef,
): Promise<Result<PublishBatchValue>> {
  const loaded = await current(deps.store, ref);
  if (!loaded.ok) return loaded;
  const { batch, attempt } = loaded.value;
  if (attempt.publication)
    return replay(deps.journal, ref, "publish", result(batch, attempt.publication));
  if (!transition(batch.state, "published").ok) return illegal(ref);
  const { baseSha, headSha, certificate } = attempt;
  if (!headSha || certificate?.verdict !== "certified") {
    return failure("not_certified", `Batch ${ref.batchId} has no certified certificate`);
  }
  if (certificate.headSha !== headSha) {
    return failure("wrong_commit", "Certificate belongs to a different commit than the batch");
  }
  const published = await publish(
    deps,
    ref.batchId,
    baseSha,
    headSha,
    describeHints(batch, attempt, certificate),
  );
  if (!published.ok) return published;
  const publication = published.value;
  const updated = withPullRequest(batch, publication.pullRequest);
  const saved = await saveStep(
    deps,
    updated,
    { ...attempt, publication },
    "publish",
    updated.state,
    {
      pullRequest: publication.pullRequest.url,
      headSha: publication.pullRequest.headSha,
      baseSha,
      reason: updated.note ?? "",
    },
  );
  return success(result(saved, publication));
}

async function publish(
  deps: PublishBatchDeps,
  batchId: string,
  baseSha: string,
  headSha: string,
  description: { title: string; body: string },
): Promise<Result<Publication>> {
  const name = `nt/${batchId}`;
  const existing = await deps.forge.findPullRequest(name);
  if (existing && existing.state !== "open") {
    return success({ pullRequest: existing, branch: { name, headSha: existing.headSha } });
  }
  const pushKey = effectKey({ batchId, sha: headSha, action: "push" });
  if (!pushKey.ok) return pushKey;
  const openKey = effectKey({ batchId, sha: baseSha, action: "open_pr" });
  if (!openKey.ok) return openKey;
  const run = onceOnly(deps.ledger);
  const pushed = await run(pushKey.value, {
    lookup: async () => {
      const found = await deps.forge.findBranch(name);
      return found?.headSha === headSha
        ? { kind: "happened", receipt: found }
        : { kind: "not_happened" };
    },
    act: async () => deps.forge.push(name, headSha),
  });
  if (!pushed.ok) return pushed;
  const opened = await run(openKey.value, {
    lookup: async (pending) => {
      const found = await deps.forge.findPullRequest(name, pending ? "open" : undefined);
      return found ? { kind: "happened", receipt: found } : { kind: "not_happened" };
    },
    act: async () => deps.forge.openPullRequest(name, baseSha, headSha, description),
  });
  if (!opened.ok) return opened;
  // The open receipt identifies the PR, but it may describe an earlier push.
  const pr = opened.value.receipt;
  if (existing && pr.state === "open") await deps.forge.updatePullRequest?.(existing, description);
  const pullRequest = pr.state === "open" ? { ...pr, headSha, baseSha } : pr;
  return success({ branch: pushed.value.receipt, pullRequest });
}
