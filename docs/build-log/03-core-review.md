# 03 · Core, review round

Review of the first version. Fixes made with Tirion.

The rules are clear and the files are small. One problem would have broken the promise of the project.

## 1. A replayed step must succeed, not fail

Omega saves a checkpoint after a step. If the process dies after a use case saved its batch but before that checkpoint, Omega runs
the same step again after the restart. Today every use case then answers `illegal_transition`, because the batch has already moved
on. The night would stop at the first unlucky crash.

Make every use case replay-safe. The caller passes the attempt number (`{ batchId, attempt }`). A use case first looks at what is
stored for exactly that attempt:

- the step is done for this attempt → return the recorded result, change nothing, and add a `replayed` event to the journal;
- the step is due → do it;
- anything else (a later attempt exists, or the step before is missing) → a real `illegal_transition`.

Store what a replay needs to return: the worktree path, the head commit, the certificate, the gate result, the decision, the merge
receipt. `claimBatch` for an attempt that exists returns it. A crash in the middle of `annotateBatch` (the Typist ran, nothing was
committed) starts that same attempt over in a fresh worktree and does not use up an attempt.

Test it for every use case: run it twice in a row with the same arguments, and run it with a fake that throws after each single
write to the store, the ledger and the journal, then run it again. State, effects and receipts must equal those of an undisturbed
run, and no action outside may happen twice.

## 2. Smaller findings

1. `judgeBatch` fails with `missing_certificate` when the Typist changed nothing, so such a batch gets stuck. It has to become a retry
   with the reason, and a human after the last attempt.
2. `mayMerge` accepts any non-empty list of passed checks. The Witness once certified while silently skipping its tests. Require the
   names: `scope`, `syntax`, `same_program`, `comments`, `tests`, `mypy`, `runtime_evidence`, each present exactly once and `passed`.
   `judge` uses the same rule.
3. `mergeBatch` has to make sure that the base branch still is the commit the certificate was made against. If someone pushed in the
   meantime, the merged result was never certified: return a retry on the new base. Ask the forge whether the pull request is merged
   already before that check, because our own merge moves the base.
4. A second attempt reuses the receipt of the first `open_pr`, so the stored pull request keeps the old head commit. Store the
   current one.
5. A pull request that a human merged: record the batch as merged by a human, with a note, and do not wait for a gate.
6. `splitIssues` uses a set. Two equal issues in the pull request against one in the baseline means one is new. Count them.
7. `TypistResult` needs two more things: `unavailable` (the provider reports a usage limit or the connection is gone) with an optional
   time to wait, and the tokens used. `unavailable` does not use up an attempt; the batch stays claimed and the caller pauses.
8. Add `ShiftBudget` to `domain`: a pure function that says whether the next batch may start, given the tokens used, the token budget,
   the time and the end of the shift. The report names the reason why the shift ended.
9. `annotateBatch` calls `diffSummary` and throws the result away. Remove what is not used.

## 3. What SonarQube found

The gate on pull request 2 is green, with 14 open issues. Fix them all:

| Rule | Where | What |
|---|---|---|
| S3776 | `domain/src/planning.ts:40` | cognitive complexity 16, 15 allowed |
| S4624 | `application/src/report-markdown.ts:6` | nested template literals |
| S6571 | `application/src/ports.ts:108` | `unknown` swallows the rest of the union |
| S6582 | `publish-batch.ts:54` and `:84`, `judgment.ts:42` | use an optional chain |
| S6353 | `planning.ts:67` | shorter character class; mind that `\\W` keeps the underscore |
| S5906 | `build-report.test.ts`, `flow.test.ts`, `replay.test.ts` | `toHaveLength` instead of a length comparison |

`pnpm check:all` passes, coverage of both packages stays at 95% or more. Do not commit.
