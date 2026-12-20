# 03 · Core: rules and use cases

Implemented with Tirion.

## Goal

The part of Night Typist that decides things: `packages/domain` (pure rules) and `packages/application` (use cases and the
ports they need). No Omega, no network, no file system here. The next brief adds the adapters and the Omega workflow.

## The story

A night shift works through batches. A batch is up to five untyped functions from one file. For each batch:

1. the Dispatcher (an Omega agent) picks the next batch and writes a brief for the Typist;
2. the Typist (Tirion) edits one file in a fresh worktree, and the crew commits the edit;
3. the Witness certifies the commit, rejects it, or says it needs a human;
4. the crew pushes the branch and opens a pull request;
5. SonarQube Cloud analyses that exact commit;
6. the crew merges, or the Reviewer (an Omega agent) sends the batch back to the Typist with concrete feedback, or a human gets it.

At most three attempts per batch. Batches run one after another, each from the newest `master`. The process can be killed with
`SIGKILL` at any moment; after a restart finished steps are not repeated and no action outside happens twice.

## Domain

Types are discriminated unions and readonly. Functions are total and pure; no `Date.now()`, no randomness.

- `Survey`: for one commit, the files with their functions (`qualname`, `line`, `annotated`, `complexity`) and a flag
  `readsAnnotations` per file.
- `planBatches(survey, { maxFunctions })`: untyped functions grouped by file in source order, methods of one class kept
  together where they fit. Files with `readsAnnotations` do not become batches: they are returned separately as parked, with the
  reason. The same survey always gives the same batches and ids. `batchId` is readable and stable:
  `<module>-<8 hex characters>` from the file path, the qualnames and the content hash of the file. The hash function is
  passed in, because `domain` may not import Node.
- `EffectKey`: rename `baseSha` to `sha`. A push and a merge are keyed by the head commit, opening a pull request by the base
  commit. A second attempt pushes a new commit, so it needs its own push key and must reuse the pull request.
- `Certificate`: the Witness's verdict for one head commit (fields as in `docs/build-log/02-witness.md` on branch
  `build/02-witness`: `verdict`, `headSha`, `baseSha`, `file`, `reasons`, `functions` with `witnessed`, `checks`).
- `GateResult`: `passed | failed | timeout`, the commit it belongs to, and the issues of the pull request.
- `splitIssues(prIssues, baselineIssues)`: an issue is old debt when the baseline has one with the same rule, file and message.
  Editing a `def` line makes SonarQube report an old complexity issue as new, and that is not the hint's fault.
- `judge(certificate, gate, attempt)`: one function that decides what happens next:
  `merge | retry(reasons) | human(reason)`.
  - certificate `needs_human` → human; `rejected` → retry while attempts remain, then human;
  - gate `failed` or any new issue → retry while attempts remain, then human. A new issue counts even when the gate passed;
  - gate `failed` with nothing but old debt → human: the Typist cannot fix it without touching logic;
  - gate `timeout` → human;
  - only a certified commit with a passed gate and no new issues → merge.
- `mayMerge(certificate, gate)`: the last guard, independent of `judge`. True only if the certificate is `certified`, every
  check in it has passed, the gate passed, there is no new issue, and both belong to the same head commit. `MergeBatch` calls it
  again right before merging, whatever was decided earlier.
- `BatchState` with its allowed transitions: `planned → claimed → annotated → certified | rejected → published → merged | parked`.
  An illegal transition is an error value.

## Application

Ports (interfaces, named after what the crew needs, not after a vendor):

| Port | What it offers |
|---|---|
| `Surveyor` | survey of a checkout |
| `Workbench` | fresh worktree for an attempt at a base commit, commit of one file, diff summary, cleanup |
| `CodeTypist` | run the Typist on a brief in a worktree; stop a leftover Typist from an earlier process |
| `WitnessBench` | certificate for a worktree |
| `Forge` | find a branch on the remote, push, find a pull request by branch in any state, open one, merge at a given commit, head of the base branch |
| `QualityGate` | baseline issues of a file; gate for a pull request at a given commit, with a time limit |
| `EffectLedger` | record intent, record outcome with a receipt, look up by key |
| `BatchStore` | batches of a shift with their state and attempts |
| `Journal` | append one event |
| `Clock`, `Hasher` | time and SHA-256 |

Use cases, one file each: `PlanShift`, `ClaimBatch`, `AnnotateBatch`, `WitnessBatch`, `PublishBatch`, `AwaitGate`, `JudgeBatch`,
`MergeBatch`, `ParkBatch`, `BuildReport`.

Every action outside goes through one helper, `onceOnly(key, { lookup, act })`:

1. the ledger has an outcome → return its receipt, do nothing;
2. otherwise ask the outside world first (`lookup`): if the action already happened there, record the outcome and return it. This
   covers a crash between the action and its receipt;
3. otherwise record the intent, act, record the outcome.
If the outside world cannot be asked, stop with an error. Never act blindly.

Details that matter:
- The Typist's own status is no evidence. Tirion sometimes ends as `incomplete` with all the work done. If the file changed, the
  Witness decides; if nothing changed, that is a failed attempt with the Typist's message as the reason.
- `PublishBatch` refuses a commit without a `certified` certificate for exactly that commit.
- A pull request that a human closed is respected: park the batch, do not open another one.
- `BuildReport` uses journal events and stored batches only. Sections: what got merged, what needs a decision, what went wrong,
  crashes and resumes, numbers. Every line carries its evidence (pull request, commit, certificate id). It returns data; rendering to
  Markdown is a separate pure function. A night without merges gives an honest report too.
- Journal events have a type, batch, attempt, step and outcome. They never contain tokens, environment variables or whole model
  replies.

## Tests first

Unit tests for every rule, table-driven where it helps. In-memory fakes of the ports live in `packages/application/test/fakes`. Cover in
particular: each row of `judge`; `mayMerge` with a certificate of another commit, with a skipped check, with a new issue under a
passed gate; `onceOnly` with a crash before the action, after the action and after the receipt; a second attempt reusing the pull
request; a closed pull request; a full batch that passes at the first attempt, one that needs feedback, one that ends with a human.

`pnpm check:all` passes, coverage of both packages is at least 95%. Follow `AGENTS.md`. Prefer small files and plain functions over
classes and frameworks. Do not touch `witness/` or `apps/`. Do not commit. Finish with the decisions this brief did not settle.

## Decisions

The brief left a few points open; these choices are now settled in code.

- **Attempt limit is three.** `MAX_ATTEMPTS = 3` in `packages/domain`. Attempts are numbered from 1; `retryOrHuman` allows a retry
  while `attempt < 3`, so a rejected third attempt ends in `human`, never a fourth claim. A retry is a new attempt on the same batch
  (`rejected → claimed`), not a new batch.
- **Batch ids.** `batchId` is `<module>-<8 hex chars>`. The suffix is the first 8 hex characters of the injected hash over
  `JSON.stringify([file.path, qualnames, file.contentHash])`. `module` is the filename stem with non-alphanumeric runs turned into
  `-` and leading/trailing dashes trimmed; an empty stem falls back to `module`.
- **State machine is the single source of truth.** `BatchState` transitions live in one `successors` table, and
  `transition(from, to)` returns an error value for anything not listed. Use cases validate their own entry state with `transition()`
  directly instead of a parallel `Set`, so there is no redundant second check to drift.
- **Witness checks gate `mayMerge`.** A certificate with zero checks, or any non-passed check, is not mergeable, matching "every check
  in it has passed".
- **Journal evidence shape.** Every `JournalEvent` carries a flat `evidence: Record<string, string>`. `judge` always writes a `reason`
  (the empty string for a `merge`), so the report can render one field uniformly.
- **Port shapes.** `AttemptRecord` keeps `number`, `baseSha`, `headSha`, `certificate`, `reason`; `StoredBatch` keeps the plan's
  `file`/`functions` beside `state`, `attempts`, `pullRequest`, `decision` and `note` (the latter two for `JudgeBatch` and `ParkBatch`
  respectively).
