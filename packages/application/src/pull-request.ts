import type { PullRequest, StoredBatch } from "./ports.ts";

/** A human can close or merge the PR between any two checkpoints. */
export function withPullRequest(batch: StoredBatch, pullRequest: PullRequest): StoredBatch {
  switch (pullRequest.state) {
    case "closed":
      return { ...batch, pullRequest, state: "parked", note: "pull_request_closed" };
    case "merged":
      return {
        ...batch,
        pullRequest,
        state: "merged",
        note: pullRequest.mergedBy === "crew" ? null : "merged_by_human",
      };
    case "open":
      return { ...batch, pullRequest, state: "published" };
  }
}
