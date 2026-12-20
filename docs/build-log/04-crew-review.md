# 04 · The crew, review round

Review of the first version. Fixes made with Tirion.

The crash tests pass on macOS and Linux, the token stays out of arguments and logs, and the code is easy to follow. The points below
decide whether the crew survives a real night. They are in order of importance.

## 1. An outage must cost time, not batches

Today a refused connection or a `502` from GitHub throws, the batch is parked, and after three of them the shift is over. A router that
restarts at 3 a.m. would end the night.

Tell three kinds of trouble apart, with one typed error each, thrown by the adapters:

| Kind | Examples | What the shift does |
|---|---|---|
| outage | no connection, DNS, timeout, HTTP 5xx and 429, GitHub's rate limits (`retry-after`, `x-ratelimit-reset`), a `git fetch`, `clone` or `push` that fails on the network | repeats the same step after a pause of 5 seconds that grows to at most 5 minutes, for as long as the shift lasts. Journal: one `outage` event when it starts, one when it ends with its length. No attempt is used up, nothing is parked |
| misconfiguration | HTTP 401, 403 without a rate limit, a missing SonarQube project, no Tirion | ends the shift at once with a clear sentence and exit code `2`: waiting does not help |
| anything else | a bug | parks this batch with the message. Five in a row end the shift, exit code `1` |

`sonar-gate` throws on 5xx today; inside its time limit that is an outage too. Repeating a step is safe, that is what the replay rules
are for. Test it with a server that is gone for a while in the middle of each outside step.

`bin/shift.sh` restarts only after a crash (a signal, or an exit code other than 0, 1 and 2).

## 2. Omega runs the agents

Dispatcher and Reviewer are called inside tool steps, so the workflow shows twelve tool steps and no agent. Make both real agent steps
of the workflow, registered with the runner, with the hand-over visible in the graph: facts → Dispatcher → claim → Typist → Witness →
judge → Reviewer → Typist. The rules stay: only a validated tool call counts, an agent cannot approve anything, and a failed agent leads
over an error edge to the fallback. A replay must not ask an agent again whose answer is already stored.

## 3. The Typist's room

A rehearsal with the night model on 24 batches showed what it needs. The files we used are in `.local/rehearsal/`; with them 8 of 8
batches were certified at the first attempt, without them 2 of 8.

- **`config/typist.toml`** as in `typist3.toml`: the provider without authentication, all roles on the night model, an access profile with
  `network`, `mcp` and `destructive` set to `deny`, and the deny rules.
- **A hook answers every permission request** with "no" and a reason (`--hooks-config`, see `deny-hooks.json` and `deny-hook.sh`). Under
  `fail-on-ask` a single question ends the whole run, and the model asks a lot. With the hook the run goes on.
- **Its own home:** `HOME` and `TIRION_HOME` point to an empty folder under `.local/<shift>/`. In the rehearsal the model searched the
  user's other projects for mypy. Pass `TMPDIR`.
- **A way to check itself:** `.typist/check <file>` in the worktree, kept out of Git with `info/exclude`. It calls
  `witness preview` by the absolute path of its virtual environment. The command is described in `.local/rehearsal/05-witness-preview.md`
  and is being built at the same time; until it is merged, use `check-hints` as the template. The brief says: run it until it says
  CERTIFIED or NEEDS HUMAN, there is no network, do not install anything, do not look for tools elsewhere, leave out a hint that cannot
  be made right without touching code and say so.
- At most 40 model requests and 10 minutes per run.
- Functions that still have no hint after a certified commit are listed in the report and in the pull request. They do not count as typed.

## 4. Several libraries in one shift

A night has room for more than one library. A shift config has `targets`, worked through in order, each with its own clone, state and
checkpoint under `.local/<shift>/<name>/`, one common journal, one deadline, one token budget and one report with a part per library. A
misconfigured target is reported and skipped; the others go on.

Per target: `name`, `fork`, `base`, `project`, `files` (several globs), `tests` (several paths), `pythonPath` (default the root),
`minPython`, `maxFunctions`. They go to the Witness as `--files`, `--tests` and `--python-path`, each repeatable.

- `shifts/night-1.json`, 3 functions per batch: `sqlparse` (base `master`, `sqlparse/**/*.py`, tests `tests`, 3.10), `toolz` (`master`,
  `toolz/*.py`, `toolz/tests`, 3.9), `cachetools` (`master`, `src/cachetools/*.py`, `tests`, python path `src`, 3.11), `jmespath.py`
  (`develop`, `jmespath/*.py`, `tests`, 3.9), `python-sortedcontainers` (`master`, `src/sortedcontainers/*.py`, `tests`, python path `src`,
  3.9). All forks belong to `Wertyk`, SonarQube projects are `Wertyk_<name>`.
- `shifts/boltons.json`: 3 functions per batch.

## 5. `doctor` before the night

`node apps/night-shift/src/cli.ts doctor --config <file>` checks everything a night depends on and prints one line each: the token and its
rights on every fork (without changing anything), the base branch, the SonarQube project and its quality profile, that the base commit
was analysed, Ollama with one tiny request to the night model, Tirion's version, the Witness on the base commit of every target, free disk
space, that the Mac is on mains power. Exit `0` only if all is well. `start` runs it first in live mode.

## 6. Smaller points

1. `runs/` is public. Replace the home directory and the repository root in everything written there, error messages included.
2. A pull request is what the maintainer reads. Title: `Add type hints to <file>: <names>`. Body: the functions, what the certificate proves
   as a small table (check, result), how many functions were confirmed by real calls, hints that were left out and why. Plain words, no
   names of models or tools.
3. Facts for the Dispatcher come from a fresh survey of the current base, because merges move the lines. A batch whose functions all have
   hints by now is closed as already done.
4. `bin/shift.sh` reads `GITHUB_TOKEN` from `.env` when it is not set, and takes an optional second argument for the shift id, so that a
   night can be continued after midnight UTC.
5. Remove the bridge to the old Witness (`project.ts`, `survey.py`, the part in the README): the Witness is in `main`, with `survey`.

## Done when

The crash matrix covers the new steps, an outage in every outside step, and two targets. `pnpm check:all` passes, also when `main` is
merged, coverage of the changed code is at least 90%. Do not start a live shift and do not touch `witness/`. Do not commit.

# Second look: the first live batch

The first live batch went well up to the pull request: picked in 4 seconds, typed in 49, certified at the first attempt in 4. Then
SonarQube never analysed it. Its GitHub App had no access to the new fork, so no event ever arrived. At night every batch of that
library would have waited five minutes and gone to a human.

1. **Notice a blind gate.** When the time limit passes and SonarQube does not list the pull request at all (not: lists it with an older
   commit), that is a `blind` gate, not a `timeout`. The first one in a target: close and reopen the pull request once, which sends the
   event again, and wait once more. If it stays blind, the target is misconfigured: the batch goes back to `planned` without using up an
   attempt, its pull request stays open and is reused later, the journal says
   `SonarQube does not see pull requests of <fork>. Give its GitHub App access to the repository.`, and the shift goes on with the next
   library. Before it ends, the shift comes back to skipped targets once.
2. **`doctor` warns about it:** if no commit among the last 5 of the base branch and no pull request has a check run of the app
   `sonarqubecloud`, print `WARN <name> SonarQube app: no analysis seen yet on GitHub`. A warning does not fail the preflight.
3. While it waits for the gate the journal gets one `await_gate waiting` event, so that the log shows what the crew is doing.

SonarQube reports 18 issues on pull request 4, the gate is green. Fix them all:

| Rule | Where |
|---|---|
| S3776 | `night.ts:74` (16), `outages.ts:33` (17), `build-report.ts:44` (18), `plan-shift.ts:15` (16) |
| S1994 | `sonar-gate/index.ts:40` |
| S4624 | `adapters/doctor.ts:155`, `night.ts:37`, `room.ts:16` |
| S3358 | `agents.ts:65` |
| S5843, S6397 | `failures.ts:64`, `config.ts:16` |
| S7503 | `actions.ts:150`, `night-shift/doctor.ts:61`, `adapters/doctor.ts:78` |
| S1874, S7737, S7780, S5906 | `config.ts:49`, `tirion-typist/index.ts:125`, `room.ts:16`, `shift.test.ts:173` |

Tests first, `pnpm check:all` passes. Do not start a live shift. Do not touch `runs/`. Do not commit.

# Third look: live batches with a pulled plug

Ten live batches went through, nearly all at the first attempt, about 90 seconds each. The process was killed with `SIGKILL` while the
Typist worked and again right after a pull request was published: one pull request and one merge per batch both times. Three things to
fix before the first night:

1. **Never skip a library because of our own merge.** A restart seconds after a merge ended with `Latest analysis is not the base
   commit`, and the whole target was skipped as misconfigured. SonarQube needs up to a minute for the new base. `doctor` and `start` wait
   for it up to 3 minutes; after that it is a warning, not a failure: old issues are then compared with the latest analysis there is.
2. **Finish what was begun.** After a restart the shift went back to the first target and left a published batch of the second one
   waiting. A target with an unfinished batch comes first, then the configured order.
3. **Tokens are always 0.** Tirion reports them in `usage.turn`: `input_tokens`, `cached_input_tokens`, `output_tokens`. The fake result in
   the tests had another shape; use a recorded real one (`~/Projects/night-typist-spike/out/run1.json`, without its text). The report shows
   input, cached and output tokens per library, and the budget counts input without the cached part plus output.
4. `shifts/night-1.json` gets `boltons` as its last target (3 functions, 3.7, as in `shifts/boltons.json`), so that a fast night does not run
   out of work.

Tests first, `pnpm check:all` passes. Do not start a live shift. Do not touch `runs/`. Do not commit.
