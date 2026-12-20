import type { MergeBatchDeps } from "./merge-batch.ts";
import { recoverMerge } from "./merge-evidence.ts";
import type { StoredBatch } from "./ports.ts";

/** A later step or a terminal batch can outlive a missing receipt (notably a
 * failed write on an older release). Observe it, never replay a superseded write. */
export async function reconcilePastIntent(deps: MergeBatchDeps, batch: StoredBatch, key: string) {
  const name = `nt/${batch.batchId}`;
  if (key.endsWith("/push")) {
    const branch = await deps.forge.findBranch(name);
    const matches = branch && key === `${name}@${branch.headSha.slice(0, 12)}/push`;
    if (batch.retryFrom && !matches) {
      await deps.ledger.releaseIntent(key);
      return batch;
    }
    await deps.ledger.recordOutcome(
      key,
      matches ? branch : { state: "superseded", observed: branch?.headSha ?? "absent" },
    );
    return batch;
  }
  const merging = key.endsWith("/merge");
  const pending = merging ? (batch.pullRequest ?? undefined) : undefined;
  const found = await deps.forge.findPullRequest(name, key.endsWith("/open_pr") ? "open" : pending);
  // A last turn may still need the action. An absent PR or a still-open
  // merge is an observation, not a successful receipt for onceOnly.
  if (batch.retryFrom && (!found || (merging && found.state === "open"))) {
    await deps.ledger.releaseIntent(key);
    return batch;
  }
  let updated = batch;
  let receipt = found;
  const attempt = batch.attempts.at(-1);
  if (found?.state === "merged" && attempt && batch.state !== "merged") {
    updated = await recoverMerge(deps, batch, attempt, found);
    receipt = updated.pullRequest;
  }
  // Write this last: a crash before the corrected batch is durable must still
  // leave the intent discoverable on the next launch.
  await deps.ledger.recordOutcome(key, receipt ?? { state: "absent" });
  return updated;
}
