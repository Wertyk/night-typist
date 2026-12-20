# Night Typist

A night crew that adds type hints to legacy Python, one small pull request at a time, and proves that nothing but the annotations changed.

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

`shifts/night-1.json` lists six targets in order. Each has a separate clone, ledger and checkpoint
under `.local/<shift>/<name>/`. The journal, report, deadline and token budget are shared. A
misconfigured library is reported and skipped. A global setup failure or no usable library exits
with 2, five consecutive unexpected failures with 1. Network outages retry without parking work.

A shift id defaults to the UTC start date. Reuse it with the same configuration to resume;
use a new id for a fresh plan. `--hours` is measured from the first start, `--max-batches` caps
one invocation, and `tokenBudget` is optional in the config. SIGINT and SIGTERM drain the
current step. On macOS `bin/shift.sh shifts/boltons.json [shift-id]` keeps the machine awake and
restarts only crashes, with the original id. Do not remove private state while a shift is active.

Run `bin/shift.sh --detach shifts/boltons.json [shift-id]` and paste `GITHUB_TOKEN` at the hidden prompt. An environment token takes precedence; only without a terminal does the script fall back to `.env` with a warning.
Delete `.env` after migrating: in our tests the sandboxed Typist could read the file and retrieve the token from the macOS login keychain, but could not read the shift process’s environment.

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

Built with Tirion, run on Omega, gated by SonarQube Cloud. Work in progress for the Night Shift hackathon (December 17-23, 2026).

Tirion is the main tool and writes all the code. Claude Code writes the briefs in
[`docs/build-log`](docs/build-log) and reviews and tests the result. The models run through Ollama
(`deepseek-v4.1-flash:1214-cloud`).
