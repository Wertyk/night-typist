# 06 · Pull the plug, in one command

Implemented with Tirion.

## Goal

A judge clones the repository, installs, and runs the pull-the-plug test without any of our keys:

```
pnpm install && pnpm judge:plug      # starts a short shift
                                     # the judge kills it in the middle of a job
pnpm judge:plug                      # carries on from the last saved step and shows what was not repeated
```

Today's `--local` shift proves this to our tests, but not to a stranger: the code it types is made up (`examples/double.py`), and the
Witness's verdicts are read from a file. After this brief the code, the edits and the Witness are real.

| Part | In the judge's run |
|---|---|
| Omega workflow, checkpoints, supervisor for the Typist's process | real, the same code as at night |
| Witness: AST proof, mypy, pytest with the recorder | real, runs on the judge's machine |
| Git: clone, worktrees, commits, pushes, squash merges | real, against a private bare repository on disk |
| Agents' answers, the Typist's edits, SonarQube's verdicts | recorded from a real night shift, each with a link to its pull request |
| GitHub | replaced by the local bare repository and a small pull request log |

The first lines of the output say exactly this. The run must never look like a live one.

## 1. Recording: `cli.ts record`

```
node apps/night-shift/src/cli.ts record --shift night-1 --target cachetools --batches <id>,<id>,... --out shifts/judge
```

Reads a **finished** shift (`.local/<shift>/<target>/state.sqlite`, its clone, `runs/<shift>/events.jsonl`) and writes:

- `base.bundle`: a Git bundle with exactly one commit, the tree at the base commit of the first batch. The library's license file is part
  of the tree. A bundle keeps third-party code out of our SonarQube analysis and our linters, and needs no network.
- `recording.json`: source repository, base commit, shift id, dates, and for every chosen batch in night order its functions, the
  Dispatcher's brief, and for every attempt: the Typist's patch, the gate's answer with its issues, the Reviewer's answer, and
  the pull request's URL. Validate with Zod on both sides.

Rules: it reads only, it never opens the shift's database for writing, it refuses a shift that is still running, and it refuses a
patch that does not apply on top of the batches chosen before it (then the judge's run could not replay it), naming the batch. Nothing
personal goes in: no home directory paths, no mail addresses.

A copy of a real shift in progress is in `.local/sample/` (one bare clone, `state.sqlite`, `events.jsonl`). Build and test against
it and against fixtures. Commit a recording made from it under `shifts/judge/`; after the night we replace it by a better one with the same
command, so nothing may depend on this particular library or these batch ids.

## 2. The judge's shift

`--local` takes `recordings` as before; a recording of the new kind selects the real Witness and the bundle as the remote. Keep the scripted
kind for our crash matrix, because it is fast. Do not fork the workflow: only adapters differ.

The recorded Typist is a separate process started through the same supervisor as Tirion (PID file, own process group), which
applies the recorded patch in the worktree over about two seconds, so that a kill in the middle leaves a real orphan with a half-written file.

## 3. `pnpm judge:plug`

A small script in `apps/night-shift/src/judge.ts`; the decisions (what was finished, what was repeated) are pure functions with tests.

- Checks first: Node >= 26, `uv` present. If something is missing, one line says what and how to install it. It then prepares the
  Witness's environment by itself (`uv sync --frozen`) and says that the first run downloads Python packages.
- Without options: continues the unfinished judge shift if there is one, otherwise starts a new one. `--fresh` starts over.
- One readable line per step, as in `night-shift.log`. The first screen tells how to pull the plug: **Ctrl+C in this window** (in this
  command it is wired to `SIGKILL` of the whole process, no cleanup, no drain) or `kill -9 <pid>` from another window.
- After a kill the next run starts with what it found: during which step of which batch the plug was pulled, which steps and batches were
  already finished and will not run again, and that the orphaned Typist was stopped, if there was one.
- At the end a table compares what should have happened outside with what did:

  ```
  Plug pulled 2 times: annotate (keys-1a2b3c4d), merge (func-5e6f7a8b)

                    expected   happened   repeated
  Typist runs             10         11          1   the run that was killed half-way
  Pushes                   9          9          0
  Pull requests            9          9          0
  Merges                   8          8          0
  ```

  `happened` is counted from the bare repository (its reflog and the `Batch:` trailers on the base branch) and the local forge's own log,
  never from the crew's ledger or journal: the crew does not mark its own homework. A run that was killed half-way and done
  again is honest work, so show it and name it. Exit code 1 if anything outside was repeated or is missing.
- `--auto <n>`: pulls the plug by itself `n` times at random moments (real `SIGKILL` from a parent process; print the seed, `--seed` repeats it),
  restarts, and ends with the same table. This also runs in CI with a fixed seed.
- A complete run without kills takes at most two minutes on a laptop.

`runs/judge/` and `.local/judge/` are ignored by Git.

## 4. README

The first section after the one-sentence description becomes "Pull the plug yourself": the three commands, what is real and what is recorded (the
table above in short form), what to look for. Move the details of the scripted shift to `docs/local-shift.md`. The README says
`shifts/night-1.json` lists five targets; it lists six.

## Done when

- `git clone` of this branch into an empty directory, `pnpm install`, `env -i HOME=<empty> PATH=$PATH pnpm judge:plug`, `kill -9` in the middle of
  `annotate`, `certify`, `publish`, `merge`, and the next run carries on each time; the table shows 0 repeated pushes, pull requests and merges.
- `pnpm check:all` passes, coverage of new code at least 90%, tests first. SonarQube's defaults apply: cognitive complexity 15, no
  nested ternaries, no unresolved promises. Do not commit.
- The log, the README and the recording contain no claim that the judge's run is live.

Another build works on the morning report at the same time (`build-report.ts`, `report-markdown.ts`, `report()` in `night.ts`). Leave those alone.
