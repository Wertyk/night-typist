# 10 · What the review found in recovery, and Omega's tool journal

Implemented with Tirion.

## What happened

An independent correctness review ran all 51 ordinary crash points, double crashes, concurrent starts and torn files: all recovered. It then found six situations that our
matrix does not contain. Report: `.local/review/report.md`; scripts: `python3 .local/review/repro.py <case>`. All six were reproduced. None of them happened in a live shift so far.

## 1. The deadline strands work (`deadline`)

Crash at `merge:during`, start again after the deadline: the shift ends at once, the merge exists on GitHub, our state says `published`, the report says "0 merged". With `merge:before` an approved
merge never happens.

A shift that starts again first finishes what was begun, then looks at the clock. Recover the active batch and every pending intent in the ledger of **every** target; the
deadline only stops new batches. The wait for a gate stays bounded (today's limit), then the batch is parked as such. The same holds for the batch in progress when the deadline arrives in a running shift.

## 2. GitHub acted, but the answer got lost (`delayedPR`, `late502`, `badreply`)

After an ambiguous answer (a 5xx, a timeout, a closed connection, invalid JSON, a truncated body) to POST or PUT nobody knows whether it happened. Today we ask once, get a stale "no", and act
again; or we park a batch that is merged.

- Ambiguous is its own outcome. Ask again with growing pauses until the answer is stable (at least three lookups over at least 20 seconds), only then repeat the action.
- `422` on opening a pull request whose head already has one means: look it up and use it.
- A merge with an unreadable answer: read the pull request; `merged: true` with our head is the receipt.
- A batch is never parked as failed while the outside state says merged. Before `park` is written after an action, look once more.

## 3. The gate's answer must belong to the commit (`aba`, `old`, `flip`)

We list the analysed commit, read the status in a second request, and list again. `GET api/project_pull_requests/list` has both in **one** entry of one response:
`commit.sha`, `status.qualityGateStatus`, `analysisDate`. Use the status from there; read it only together with the SHA. Read the issues afterwards, and the list again after the issues: if `analysisDate` or the SHA
changed, start over. The conditions from `qualitygates/project_status` are only for the text of the feedback, and only if they agree with the status. A pull request without a `status` is not analysed yet.

## 4. The base moved between the certificate and the merge (`advance`)

GitHub's merge call pins the head, not the base. Nobody else pushes to our forks at night, but the claim "what was merged is what was certified" must not depend on it.

- After the merge compare the tree of the merge commit with the tree of the certified head. Equal: the receipt says so (`tree: "certified"`). Not equal: journal `merged_on_moved_base`, report it under "what went
  wrong", and run the Witness on the merge commit against its parent; if it is not `certified`, stop working on this library and say so in the report.
- `doctor` reads the protection of the base branch and warns when GitHub does not enforce "branches must be up to date" and the SonarQube check. (With both set, GitHub itself refuses the merge on a moved base: answer 405 or
  409. Treat that as: base moved, start the batch again from the new base.)

## 5. The local forge repeats a batch (`afterbase`)

Crash at `base:during`, somebody else commits to the base, resume: the local forge no longer recognises its own merge, because it only looks at the tip. Look for the merge in the history
of the base. This is the judge's path, so it matters.

## 6. Omega's own tool journal

Every start prints `OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT: tool calls re-run on resume: no durable tool journal`. It is harmless here, since the ledger makes a repeated step a no-op, but a reader sees an
alarm, and they are right to ask why we do not use what Omega offers. Give the runtime a durable journal (`orchestration-workflows-execution.md`, search for "tool journal"; types in
`dist/tool-journal-*.d.ts` and `dist/runtime.d.ts`), one per batch under `.local/<shift>/<target>/`, so that a finished tool step is read from the journal on resume.

- Our tools can be repeated safely, and the journal has to know it, otherwise Omega refuses a step that was interrupted half-way. The ledger stays: the journal knows what Omega did, only the ledger asks GitHub what really
  happened. Write this division of work into `docs/build-log/10-recovery-holes.md` in five lines, because it is the question a reader will ask.
- If the journal breaks a guarantee we have today, leave it out, silence nothing, and write here exactly why with a minimal reproduction. A wrong recovery is worse than a warning.

Omega keeps one tool journal per batch in `.local/<shift>/<target>/tools/<run-id>.json`.
The checkpoint names the next step; the journal can replay a result that finished before that checkpoint was written.
Tools are marked idempotent so Omega can re-enter one interrupted before its result was saved.
The SQLite ledger records intent before a write and keeps the outside receipt, independently of Omega.
When an intent has no receipt, the crew asks the forge what happened before it risks another write.

## 7. Small things in `pnpm judge:plug`

- Times in the judge's local time zone; the header names the zone. Today it shows UTC, three hours away from the reader's clock.
- An empty line between batches.
- `--auto` prints which step each cut is meant for, so that a reader can follow.

## Done when

- Each case of the review (`deadline` at both points, `afterbase`, `advance`, `aba`, `old`, `flip`, `delayedPR`, `late502`, `badreply`, `replyPR`) is a test.
- The crash matrix has the new points: after the deadline, in the second library, during an ambiguous answer, with the journal.
- `pnpm judge:plug --auto 8 --seed 1` to `--seed 5` end with 0 repeats. A state directory written by the version on `main` is resumed correctly (the running shift must be able to continue after an update).
- `pnpm check:all` passes, coverage of new code at least 90%, tests first, SonarQube's defaults apply. Do not commit.

A live shift runs on this machine: never write to `~/Projects/night-typist`, never stop processes you did not start, send nothing to GitHub. Other builds change `witness/` and the report
(`build-report.ts`, `report-markdown.ts`, `night.ts` `report()`) at the same time: keep changes there small.

## Review, round 2

Run against the review's own scenarios, with the mock brought up to GitHub's and SonarQube's real answers: `deadline` at both points, `delayedPR`, `replyPR`, `late502`, `badreply`, `old`, `flip`, `aba` and `advance`
all end as they should. Omega's warning is gone, because its journal is there. Two things remain, both about a long night:

1. **One dropped connection stops a library until the morning.** After a squash merge the merge commit is never in our clone, so `mergeTree` always fetches. `inspectMerge` turns every error of it into
   `tree: "unverified"`, and `unsafeMerge` then ends the work on this library. With 300 merges a night that will happen. An outage is an outage: let it reach the retry of the step (the merge itself is in the ledger and is not repeated).
   `unverified` is only for an answer that will not change (the commit does not exist, the object is broken). And look again before giving up: at the next batch, at the end of the library and after a restart an `unverified` merge is
   compared once more; only a merge that is really different and not certified stops the library.
2. **Housekeeping must not cost a finished change.** From tonight's live log, the first real failure of the crew:

   ```
   16:15:30 claim      sql-335cedea  attempt 2  claimed
   16:18:33 unexpected sql-335cedea  attempt 2  ENOTEMPTY, Directory not empty: '[repo]/.local/night-1/sqlparse/home-KgqANM'
   16:18:33 park       sql-335cedea  attempt 2  parked
   ```

   A background process of Tirion still wrote into its home directory while we removed it. The Typist had finished. Removing a temporary directory is retried for a few seconds and then left to the start of the next shift, with a line
   in the journal; it never throws. Look for the same pattern elsewhere (worktrees, temporary clones, `uv` and Git lock files) and end Tirion's own children with it: the process group, not only its first process.
3. A batch parked by an unexpected error of the crew is tried once more at the end of its library, if there is time. Its first failure stays in the journal.

Tests first, with a process that keeps writing into the directory, and a fetch that fails once. Then `pnpm check` once, `pnpm judge:plug --auto 8 --seed 6` once. Do not commit.

## The token: not in a file, not in the keychain

The plan was to move the crew's GitHub token from `.env` to the macOS keychain. Measured inside the Typist's sandbox (network and local IPC closed), with fake tokens:

| Where the token is | A script in the Typist's worktree |
|---|---|
| `.env` in the crew's folder | reads it |
| login keychain | finds the item with `security`, exactly as outside; an item stored with `security add-generic-password` is handed out without a question |
| environment of the shift's process | `sysctl KERN_PROCARGS2`, `ps`, `lldb`, `lsof`: all refused, while the same script reads it outside the sandbox |

So the keychain gives a feeling of safety and nothing else here. The token belongs in the memory of the shift and nowhere else:

1. `bin/shift.sh` takes GITHUB_TOKEN from the environment, else asks for it on the terminal without echo, else, without a terminal, reads `.env` with the warning. Remove the keychain lookup and its advice.
2. `bin/shift.sh --detach <config> [shift-id]`: asks for the token, then continues in the background, independent of the terminal (`nohup`, own process group, output in `.local/<shift>.out`), and prints the process id, the log to
   follow and how to stop it. The token passes through the environment, never through arguments or a file.
3. A restart after a crash keeps it in memory, as today. `doctor` warns about a token in `.env` and says: start with `bin/shift.sh --detach ...` and paste it, then delete the file.
4. README: the two lines about it, with the table above in one sentence.

Tests with a pseudo terminal for the question, with fake tokens; none of them may show up in the output, the log, `ps` arguments or a file.
