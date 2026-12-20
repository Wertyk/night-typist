# 04 · The crew: adapters and the Omega night shift

Implemented with Tirion.

## Goal

`node apps/night-shift/src/cli.ts start --config shifts/boltons.json` types real Python code overnight, survives `SIGKILL` at any
moment, and never does anything twice outside. The decisions live in `domain` and `application`; this brief connects them to the
world and lets Omega run them.

Omega docs for this brief are in `.local/omega-docs/`. The installed types in `node_modules/@future-agi/omega-core/dist` are the
truth when they disagree. Facts we measured:

- Register the model explicitly: `createOmega({ agents, providers: [createProviderFromModel("ollama:deepseek-v4.1-flash:cloud")] })`.
- Tirion keeps running when its parent is killed with `SIGKILL`, and Omega does not store the child's PID.
- Tirion refuses to work under `/tmp` and `$TMPDIR` in `fail-on-ask` mode. Worktrees belong under `.local/`.
- Tirion can exit `1` with `outcome.status = "incomplete"` after finishing the work. Its status is no evidence.
- SonarQube Cloud analyses a pull request within 10 to 35 seconds. It ignores commits that change no file.
- `GET https://sonarcloud.io/api/project_pull_requests/list?project=<key>` gives `commit.sha` per pull request: that is how we know
  which commit was analysed. Public projects need no token.

## Omega workflow

One workflow run per batch, built with `defineWorkflow`, run by `AgentWorkflowRunner`. Steps call use cases and contain no rules:

```
dispatch → claim → annotate → certify → judge ─┬─ merge path: publish → await_gate → judge_gate ─┬─ merge → record
   ▲ agent   tool     tool       tool          │                                                 │
   │                                           ├─ retry: review (agent) ──────────┐              ├─ retry: review ─┐
   │                                           │     loop edge back to claim ◄────┴──────────────┴─────────────────┘
   │                                           └─ human: park → record                            human: park → record
```

- **Dispatcher** (agent): gets the next few planned batches with facts (functions, complexity, open SonarQube issues on those lines,
  whether the file has tests) and calls one tool, `pick_batch({ batchId, brief })`. The tool accepts only an offered id. If the agent
  fails twice, the first planned batch is taken with a standard brief, and the journal says so.
- **Typist**: Tirion, started through Omega's `SubagentSupervisor` and `createShellSubagentProfile` with
  `LocalSandbox({ inheritEnv: false })`.
- **Reviewer** (agent): gets the Witness's reasons or the new SonarQube issues plus the diff, and calls one tool,
  `send_back({ feedback })` or `ask_human({ question })`. It cannot approve anything; there is no tool for that. If it fails twice,
  the raw reasons go to the Typist.
- Text from the repository, from issues and from tools is data. The instructions of both agents say so.
- Loop edge with `loop.maxPasses`; step ids are stable, because a checkpoint names them.

**Checkpoints.** On every `workflow.checkpointed` write the whole checkpoint to a temporary file in the same folder, `fsync` it,
rename it over the old one, `fsync` the folder. On start, a batch with a checkpoint is resumed with `runner.resume`, others start
fresh. A checkpoint that cannot be read or no longer fits the workflow is kept aside, and the batch starts again from the stored
state: the use cases are replay-safe, so nothing happens twice.

## Adapters (`packages/adapters/src/<name>/`)

| Adapter | Notes |
|---|---|
| `git-workbench` | one clone under `.local/<shift>/repo`, a fresh detached worktree per run of an attempt. Commits **everything** the Typist changed, so that the Witness sees an edit outside the file. Author `Night Typist` with a noreply address from the config. The message lists the functions and has the trailers `Batch:` and `Attempt:`. Commit messages and pull requests describe the change and its certificate; they do not name models or tools |
| `tirion-typist` | runs `bin/typist.sh`, a wrapper that writes its PID to a file and then does `exec tirion ...`, so the PID file names Tirion itself. `stop` and the start of a shift read PID files: kill a process only if its command line contains our worktree path, first `SIGTERM`, then `SIGKILL`. Flags: `--in-process --cd --prompt - --format result-json --prompt-permission-mode fail-on-ask --no-subagents --no-memory-auto-save --max-model-requests --timeout`. Settings in `config/typist.toml` through `TIRION_SETTINGS_PATH`. Parse the result with Zod. Exit `75` and usage-limit errors mean `unavailable` |
| `witness-cli` | `uv run --project witness witness certify ...`; exit `0`, `1`, `3` give a certificate, `2` is an error of the Witness: try once more, then park the batch as `witness_error`. Also `witness survey --repo <dir> --files <glob>`, which prints `{ schema_version, sha, files: [{ path, content_hash, reads_annotations, functions: [{ qualname, line, annotated, complexity }] }] }` |
| `github-forge` | REST with `fetch`. Push with `git push --force-with-lease=<branch>:<expected>` to `nt/` branches only, refuse any other name. The token comes from `GITHUB_TOKEN` and reaches git through environment configuration, never through arguments, remotes or logs. Merge with squash and the `sha` parameter. Look for pull requests in every state |
| `sonar-gate` | wait until the list shows our head commit, then read `qualitygates/project_status` and all pages of `issues/search` for the pull request. Poll every 5 seconds, back off on 429 and network errors, give up at the time limit with `timeout`. Baseline issues: the open issues of the file on the base branch |
| `sqlite-state` | `node:sqlite`, one file per shift, WAL, `synchronous = FULL`; ledger and batch store |
| `journal` | `events.jsonl`, append and `fsync`; a torn last line after a crash is cut off on start and reported. It also writes `night-shift.log`, one readable line per event: `02:14:07 typist   mathutils-1a2b3c4d  attempt 1  5 functions, 22 s` |

Every child process gets an explicit environment. `GITHUB_TOKEN` reaches only git. A test proves that the environment and the
arguments of Tirion and of the Witness contain no token.

## The shift (`apps/night-shift`)

- `start --config <file> [--hours 7] [--max-batches n] [--shift <id>]`: creates the shift or continues it when it exists. One process
  per shift, guarded by a lock file that survives a crash (a stale PID does not block).
- Batches one after another. Before each batch ask `ShiftBudget`. On `unavailable` wait with a growing pause, at most 15 minutes at a
  time, write it to the journal, and go on. Never exit because of a limit.
- A batch that fails with an unexpected error is parked with the message. Three unexpected errors in a row end the shift with a
  report and exit code `1`.
- `SIGTERM` and `SIGINT` finish the current step, write the checkpoint and exit with `0`.
- At the end: worktrees removed, report written, summary printed. `report --shift <id>` writes the report again from the journal.
- Public output goes to `runs/<shift>/`: `night-shift.log`, `events.jsonl`, `certificates/`, `report.md`. Private state goes to
  `.local/<shift>/`.
- `bin/shift.sh <config>`: `caffeinate -dimsu`, starts the shift, starts it again 5 seconds after a crash, at most 50 times, and
  appends every crash with time and exit status to `runs/<shift>/crashes.log`.
- `shifts/boltons.json` is the config of the real target: fork `Wertyk/boltons`, base `master`, SonarQube project `Wertyk_boltons`,
  files `boltons/*.py`, tests `tests`, Python 3.7, at most 5 functions per batch.

## The brief for the Typist

A rehearsal with the night model showed that 2 of 8 batches pass at the first attempt, and why the others fail. So the standard brief
(`apps/night-shift/src/typist-brief.ts`, a pure function with tests) always says:

- which functions, in which file, and that nothing else may change;
- `from __future__ import annotations` is required right after the module docstring: Python 3.7 to 3.13 evaluate hints at import;
- only names that exist in the minimum Python version, imported from `typing` or `collections.abc`; a private `TypeVar` is allowed;
- no `cast`, no `type: ignore`, no hint without a value, `Any` only where the value really can be anything;
- a local variable that starts as an empty container may get a hint together with its value: `_items: List[int] = []`;
- look at every `return` before writing a return type, including early returns such as `return None, None`;
- generators return `Iterator` or `Generator`.

A retry brief contains the reasons of the Witness or of SonarQube word for word, the Reviewer's feedback, and says that the worktree is
fresh: the previous diff comes along as text, so that good hints are not lost.

## Local mode, for tests and for the judges

`--local` runs the real workflow, the real use cases, the real SQLite, journal and checkpoints against stand-ins for the outside:
a bare git repository as remote, a small file-based pull request service that counts every push, opening and merge, a gate that
answers from a file, a Typist that applies prepared edits, and Omega's scripted model for both agents. The output says in its first
line that the answers are recorded. No network, no keys.

`NIGHT_TYPIST_CRASH_AT=<step>:<before|during|after>` kills the own process with `SIGKILL` at that point, once. It works in local mode
only. `during` means: after the action outside, before its receipt.

## Tests first

- **Crash matrix:** for every step and each of the three points, start the local shift, let it die, start it again until it ends.
  Compare with an undisturbed run: the same batches merged and parked, exactly one pull request and one merge per merged batch, no
  second run of the Typist for an attempt that already had a commit. Also two crashes in one batch, and a crash while the checkpoint is
  being written.
- A leftover Typist: the crash leaves a process that keeps writing into the old worktree. The new attempt is not affected, and the
  process is gone.
- Adapters against real git repositories and a local HTTP server, including errors, pages, 429, a closed pull request, a moved base
  branch, a commit that is never analysed.
- One full local shift with: a batch merged at once, one merged after feedback, one parked by the Witness, one parked after three
  attempts, one `unavailable` pause.

`pnpm check:all` passes, coverage of the new code is at least 90%. Keep functions small: SonarQube reports cognitive complexity
above 15. Do not touch `witness/`. Do not commit. Finish with the decisions this brief did not settle.
