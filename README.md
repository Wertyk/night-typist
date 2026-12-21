# Night Typist

[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=Wertyk_night-typist&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=Wertyk_night-typist)

A night crew of AI agents that adds type hints to legacy Python, one small pull request at a time, and proves that nothing but the annotations changed.

Nobody reviews 900 type hints. A maintainer can review a proof: every pull request of the crew carries a certificate from the **Witness**, a deterministic program that shows that
only annotations changed, that the tests still pass and that the module imports alike on the promised Python versions, and SonarQube's quality gate on the same commit. Only then does the crew merge. In the
morning the maintainer reads one page: what changed, what needs them, what went wrong and how far to trust the rest.

**For judges:** [demo video](https://youtu.be/91tHvWKOJrA) (2:56) · [pull the plug yourself](#pull-the-plug-yourself) with one command, no keys or model needed · [log of the night](runs/night-1/night-shift.log) ·
[morning report](runs/night-1/morning/report.png) · [SonarQube project](https://sonarcloud.io/project/overview?id=Wertyk_night-typist)

## The first night

20 December 2026, 17:59:27 to 00:59:17 Moscow time: **6 h 59 min 49 s alone, no restart, no human.** Six forks of real libraries.

[![Morning report: Good morning. 256 merged, 15 need you. Below, the night as a strip of 256 merged pull requests.](runs/night-1/morning/preview.png)](runs/night-1/morning/report.png)

|                                 |                                                                                                                                                                                                |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pull requests merged            | **256**, each with a certificate and a passed SonarQube gate. Asked again on 21 December, SonarQube [confirms](runs/night-1/sonarqube-again.json) it for all 256 merged commits                |
| Handed to a person              | 16: 7 because SonarQube flagged complexity that was there before, 7 stopped by our own housekeeping (see below), 2 others. 6 more files were left out from the start                           |
| Functions that got hints        | 621 got all their hints; real values passed through 600 of them in the tests. Functions that got only some of their hints are not counted                                                      |
| Versions refused by the Witness | 2, both sent back with the reason; one merged on the second try, the other was stopped by housekeeping                                                                                         |
| Hints that say `Any`            | 637 of 1,561, counted in 254 of the 256 merges. That is the weak spot of night 1, see below                                                                                                    |
| Version of the crew             | [`8695ad1`](https://github.com/Wertyk/night-typist/tree/8695ad1), pull requests #1 to #5. Everything later came after the start of this night, see below                                       |
| Log                             | [`runs/night-1/`](runs/night-1): [`night-shift.log`](runs/night-1/night-shift.log) (2,978 lines, times in UTC: 14:59:27 to 21:59:17), `events.jsonl`, every certificate, the crew's own report |
| Morning report                  | [The page as a picture](runs/night-1/morning/report.png), [as HTML](runs/night-1/morning/report.html), [as text](runs/night-1/morning/report.md). Formed by the crew's code after the shift    |

Pull requests per fork: [sqlparse](https://github.com/Wertyk/sqlparse/pulls?q=is%3Apr+is%3Amerged), [toolz](https://github.com/Wertyk/toolz/pulls?q=is%3Apr+is%3Amerged),
[cachetools](https://github.com/Wertyk/cachetools/pulls?q=is%3Apr+is%3Amerged), [jmespath.py](https://github.com/Wertyk/jmespath.py/pulls?q=is%3Apr+is%3Amerged),
[python-sortedcontainers](https://github.com/Wertyk/python-sortedcontainers/pulls?q=is%3Apr+is%3Amerged), [boltons](https://github.com/Wertyk/boltons/pulls?q=is%3Apr+is%3Amerged).

**A second opinion.** For four of the libraries people have published stubs (typeshed and `sortedcontainers-stubs`). The crew never saw them. Where both sides gave a type:

| Library                          | Places | Same | Crew gave up with `Any` where people did not |
| -------------------------------- | -----: | ---: | -------------------------------------------: |
| boltons (first 36 pull requests) |     50 |   40 |                                            2 |
| python-sortedcontainers          |     60 |   43 |                                            0 |
| jmespath.py                      |    117 |   43 |                                           13 |
| cachetools                       |      9 |    9 |                                           14 |

Most differences in jmespath.py are `Dict[str, Any]` where typeshed has a precise `TypedDict`; such types with an `Any` inside still count as compared. The model may have seen typeshed in training; the comparison says how often the crew
agrees with careful people, not that it is right.

**The version of today.** Pull requests #6 to #12 came after the start of that night and changed the Witness, recovery, the brief and the report. This version has not worked a whole night. It passed
its tests and the replay below, and one [recorded live run](runs/live) of 12 minutes on boltons with two `kill -9`: 3 pull requests merged, one left to a person, no push or pull request
twice, and 1 `Any` in 19 new hints.

## The crew

| Role       | Who                                            | Does                                                                                                                                                                                                                                      |
| ---------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dispatcher | Omega agent, DeepSeek V4.1 Flash               | Picks the next batch of up to three functions from facts: complexity, open SonarQube issues on those lines, tests, readers of annotations. Says in at most 50 words why and what to watch. It sees no code, so it may not prescribe types |
| Typist     | [Tirion](https://www.tirioncode.com), headless | Writes the hints in a fresh worktree: no network, no tokens, a hook that refuses every permission request. Checks its own work with `./.typist/check` until the Witness's preview certifies it                                            |
| Witness    | Deterministic Python, [`witness/`](witness)    | Compares base and head: only annotations changed, in one file; mypy has no new errors; the tests pass under a runtime recorder (typeguard) that checks hints against real values; the module imports alike on every promised Python       |
| Reviewer   | Omega agent                                    | Turns a refusal of the Witness or new SonarQube issues into one concrete instruction for the Typist, at most twice, or into a question for a person. It has no tool to approve                                                            |
| Gate       | SonarQube Cloud                                | Analyses the pull request in the fork. Merge needs a certificate and a passed gate **for the same commit**; status and commit are read from one answer                                                                                    |
| Reporter   | Omega agent                                    | Writes the short handover note of the morning report. It may choose and phrase, never state: numbers, names and claims are checked against the facts in code                                                                              |

Each batch is one Omega workflow (`dispatch → claim → annotate → certify → publish → gate → merge → record`, with a review loop back to the Typist) with checkpoints and Omega's
durable tool journal. A SQLite ledger records every outside action before it happens and asks GitHub what really happened before it repeats anything. Pull the plug at any moment and
the next start finishes what was begun.

## Pull the plug yourself

With Node 26+, pnpm, Git and uv, no keys or model needed:

```bash
pnpm install
pnpm judge:plug   # press Ctrl+C while the Typist is editing, or use the printed kill -9 command
pnpm judge:plug   # resume, then let it finish
```

This is a **local replay**, not a live shift. The Witness runs the bundled library's tests, so
use only a recording you trust. Before replay, the judge uses uv to install missing CPython
versions for the import checks (3.10–3.14 for the bundled recording, about 30 MB each).
It skips versions marked `staticOnlyPython`. The first run also downloads Python packages.

| Real, on your machine                                     | Recorded or replaced                                       |
| --------------------------------------------------------- | ---------------------------------------------------------- |
| Omega workflow, checkpoints and supervised Typist process | Dispatcher selections, Reviewer answers and Typist patches |
| Witness: AST proof, mypy, pytest and runtime recorder     | SonarQube decisions and issues                             |
| Git clone, worktrees, commits, pushes and squash merges   | A private bare repository and a PR log instead of GitHub   |

Watch `annotate`, `certify`, `publish` or `merge`. Ctrl+C kills the shift immediately, without
a graceful shutdown. Restart to see which batches and steps are already saved. An interrupted
edit can cost another Typist run; **pushes, pull requests and merges should show zero repeats**.
The totals come from the writer, Git and the local forge, not the crew's own receipts.

`pnpm judge:plug --fresh` starts over. A completed run starts over automatically. For a repeatable
experiment, `pnpm judge:plug --auto 4 --seed 7` starts fresh and a parent process kills and
restarts the shift four times. Inspect `runs/judge/` and `.local/judge/` for the evidence.
The [recording](shifts/judge/recording.json) links the original PRs. This snapshot retained
Dispatcher picks but not their wording; its briefs restate the selected functions.
See [local shifts](docs/local-shift.md) for recording instructions and the fast scripted version.

## What went wrong, and what we changed

The crew and the way we built it got things wrong. Each of these is in [`docs/build-log`](docs/build-log), with the measurement.

- **The Witness certified twelve changes it should not have.** An independent correctness review found them while the first night was running: a bare `x: int` that turns a name into a local
  variable, a `TypeVar` bound that cannot be imported on Python 3.11, a future import that moves the docstring, and more. None of them occurred in the first night: a separate script
  looked for each pattern in every merged commit, and the stricter Witness certifies 252 of the 256 again ([each result](runs/night-1/recertified.json)). The other 4, in python-sortedcontainers, it now hands to a person because it does
  not yet know that the standard `reprlib.recursive_repr` decorator reads no annotations: too careful, not wrong. The Witness now imports the module for real on every promised version
  ([09](docs/build-log/09-witness-holes.md)).
- **Nearly half the hints in toolz and cachetools said `Any`** (41% and 50%). Two causes. The Dispatcher, which cannot see the code, suggested types such as `Dict[str, Any]`, and the
  brief only said to avoid `Any` when possible. Repeated four or five times with the night model on the same eight groups of functions: the old brief gave 19% `Any` (0 to 38% per run), with the
  Dispatcher's notes 21% (31% in toolz and cachetools), the new advice 0.5% (2 of 389 places). The Dispatcher no longer suggests types, and the Typist is told what to use instead
  ([11](docs/build-log/11-say-something.md)). The morning report now counts `Any` through aliases; the old count missed `Any as _Any`.
- **The Reporter wrote a false sentence** about a merged change ("may behave differently"); the state of a change now limits what the note may say about it ([07](docs/build-log/07-morning-report-review.md)).
- **Recovery had six gaps** outside our crash matrix: a lost answer from GitHub, a gate status of another commit, a deadline reached after a crash. All are tests now ([10](docs/build-log/10-recovery-holes.md)).
- **Seven changes were lost to housekeeping** in the first night: a temporary folder could not be removed while a process of the Typist still wrote into it, and the batch went to a person. Cleaning up can no longer fail a batch, and such a batch is tried once more ([10](docs/build-log/10-recovery-holes.md)).
- **The token.** A script in the Typist's sandbox can read files and ask the login keychain, but cannot read the environment of the shift. `bin/shift.sh` now asks for the crew's token at a
  hidden prompt and keeps it in memory. It still accepts a `.env` file, with a warning; the first night and the live run below used one.

## What the certificate proves, and what it does not

`certified` means the one-file change passed the Witness's structural and reader checks,
introduced no detected mypy or test failures, and contradicted no hint on a tested call that
returned or yielded. By default, on every Python from `--min-python` through 3.14 the two imports
exposed matching interfaces (apart from hint metadata and new typing names), or raised the same
error. `imported_versions` lists successful pairs only. The operator can explicitly waive imports
for a version with `--static-only 3.7` (`"staticOnlyPython": ["3.7"]` in a shift); the static rules
still apply and the certificate records the exception in `static_only_versions`.

`witness survey` lists `available_versions` and their absolute `interpreters` paths. The room and
crew use the same paths via repeatable `--interpreter 3.11=/absolute/path` arguments. Install missing
interpreters with `uv python install`: a gap fails `doctor` and is a Witness error (exit 2), not a
verdict about the hints.

This is not a proof for untested inputs, external consumers or arbitrary reflection. Check
`witnessed` for actual call coverage. Only run on trusted repositories: the import probes block
Python networking, but neither the probes nor the test runner are a security sandbox.

## Run a live shift

```bash
node apps/night-shift/src/cli.ts doctor --config shifts/night-1.json
node apps/night-shift/src/cli.ts start --config shifts/boltons.json --hours 7 --max-batches 1 --shift trial
```

Omitting `--local` **publishes and squash-merges real pull requests**. Use an isolated machine
and a trusted fork: the verifier runs repository tests. Supply `GITHUB_TOKEN` with contents and
pull-request access to the fork. Configure PR analysis on SonarQube Cloud, protect the base
branch against concurrent updates, and have Git, uv, Tirion and Ollama available. The supervisor
uses `config/typist.toml`. The default Witness project is `witness`; override `witnessProject` in
the shift config to use another checkout. The installed Witness must support `survey` and, for
non-root layouts, `--python-path`. The Typist's `./.typist/check` uses `preview` when available,
otherwise it checks a disposable commit. New work starts only after `doctor`; a resumed shift first finishes what was begun. It checks read-only
fork permissions, the Python profile and base revision, a base survey, model and machine readiness
(including at least 1 GiB free). It never pushes a probe change.

`shifts/night-1.json` lists six targets in order. Each has a separate clone, ledger and checkpoint
under `.local/<shift>/<name>/`. The journal, report, deadline and token budget are shared. A
misconfigured library is reported and skipped. A global setup failure or no usable library exits
with 2, five consecutive unexpected failures with 1. Network outages retry without parking work.

A shift id defaults to the UTC start date. Reuse it with the same configuration to resume;
use a new id for a fresh plan, and after an update of the crew: a resumed shift trusts the gate results it saved. `--hours` is measured from the first start, `--max-batches` caps
one invocation, and `tokenBudget` is optional in the config. SIGINT and SIGTERM drain the
current step. On macOS `bin/shift.sh shifts/boltons.json [shift-id]` keeps the machine awake and
restarts only crashes, with the original id. Do not remove private state while a shift is active.

Run `bin/shift.sh --detach shifts/boltons.json [shift-id]` and paste `GITHUB_TOKEN` at the hidden prompt. An environment token takes precedence; only without a terminal does the script fall back to `.env` with a warning.
Delete `.env` after migrating: in our tests the sandboxed Typist could read the file and retrieve the token from the macOS login keychain, but could not read the shift process’s environment.

## How this is built

- **Tirion is the main tool and wrote all the product code**, each part from a brief in [`docs/build-log`](docs/build-log). Every change went through a pull request and SonarQube's gate
  ([#1–#12](https://github.com/Wertyk/night-typist/pulls?q=is%3Apr)); `main` is protected and nothing merges without the gate. SonarQube stopped #3, #4, #6, #8 and #9, and
  Tirion fixed the causes. Since #10 the brief asks Tirion to check changed files with the SonarQube MCP server before a pull request; #10 and #11 passed the gate at the first try. The taint
  analysis of `main` found an argument injection that pull requests had not shown; #12 fixes it.
- **Omega** runs the crew at night: agents, workflows, checkpoints, the tool journal.
- **SonarQube Cloud** gates this repository and each fork's pull requests at night.

### AI tools used

- **Tirion** (Sonar): writes the code. For building it used GPT-6.3 Astra (OpenAI) through a ChatGPT subscription; at night the Typist and the agents use DeepSeek V4.1 Flash
  (`deepseek-v4.1-flash:1214-cloud`) through Ollama Cloud.
- **Claude Code** (Anthropic, Claude Opus 5.5): planned the work, wrote the briefs and reviews in `docs/build-log`, ran the independent checks and experiments, wrote this README and
  published the night's log and gave the morning report its layout.
- **Codex CLI** (OpenAI, GPT-6.3 Astra): two independent correctness reviews, one of the Witness and of recovery during the build, one of this README and its evidence
  at the end ([12](docs/build-log/12-final-review.md)).
- **SonarQube MCP Server**: lets Tirion read SonarQube's rules and analyse code before a pull request.

Apache-2.0. Night Shift hackathon by WeMakeDevs, Sonar and Future AGI, December 2026.
