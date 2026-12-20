# Night Typist

A night crew that adds type hints to legacy Python, one small pull request at a time, and proves that nothing but the annotations changed.

Built with Tirion, run on Omega, gated by SonarQube Cloud. Work in progress for the Night Shift hackathon (December 17-23, 2026).

## Run a recorded shift

With Node 26 and `pnpm install --frozen-lockfile`:

```bash
node apps/night-shift/src/cli.ts start --local --config shifts/boltons.json --shift rehearsal
node apps/night-shift/src/cli.ts report --shift rehearsal
```

This needs neither credentials nor a network. The Omega workflow runs against a private bare
Git remote, scripted agents, and the edits and verdicts in `shifts/recorded.json`. Expect two
merges and two hand-offs in seven attempts, including one availability pause. Inspect
`runs/rehearsal/` for the public evidence and `.local/rehearsal/boltons/effects.json` for the counts.
A config can supply another `recordings` path. Each shift copies its answers once.

For example, set `NIGHT_TYPIST_CRASH_AT=merge:during` on a **new** local shift. The process
kills itself after the merge but before its ledger receipt. Repeat the command with the same
shift id to recover. Each `step:before`, `step:during` or `step:after` fires once per shift.
`push:during` and `base:during` stop between a bare Git ref change and its file-service count.
`open_pr:during`, `checkpoint:during` and `typist:during` target the PR opening, checkpoint
replacement and a live orphan respectively. `pnpm check:all` exercises these in subprocesses.
Omega warns that a workflow tool may run again on resume. This is intentional: the application
checks its SQLite receipts and reconciles missing ones with Git and the forge before acting.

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
otherwise it checks a disposable commit. Live starts run `doctor` first. It checks read-only
fork permissions, the Python profile and base revision, a base survey, model and machine readiness
(including at least 1 GiB free). It never pushes a probe change.

`shifts/night-1.json` lists five targets in order. Each has a separate clone, ledger and checkpoint
under `.local/<shift>/<name>/`. The journal, report, deadline and token budget are shared. A
misconfigured library is reported and skipped. A global setup failure or no usable library exits
with 2, five consecutive unexpected failures with 1. Network outages retry without parking work.

A shift id defaults to the UTC start date. Reuse it with the same configuration to resume;
use a new id for a fresh plan. `--hours` is measured from the first start, `--max-batches` caps
one invocation, and `tokenBudget` is optional in the config. SIGINT and SIGTERM drain the
current step. On macOS `bin/shift.sh shifts/boltons.json [shift-id]` keeps the machine awake and
restarts only crashes, with the original id. It reads `GITHUB_TOKEN` from `.env` if not set. Do not remove private state while a shift is active.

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

## How this is built

Tirion is the main tool and writes all the code. Claude Code writes the briefs in
[`docs/build-log`](docs/build-log) and reviews and tests the result. The models run through Ollama
(`deepseek-v4.1-flash:1214-cloud`).
