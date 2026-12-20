# Local shifts

## The fast scripted shift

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
replacement and an orphan respectively. `pnpm check:all` exercises these in subprocesses.
Omega warns that a workflow tool may run again on resume. This is intentional: the application
checks its SQLite receipts and reconciles missing ones with Git and the forge before acting.

## Record a finished night

Choose completed batch IDs from `runs/<shift>/events.jsonl`. Keep the original clone and
SQLite state in `.local/<shift>/<target>/`. For example, with `BATCHES` set to comma-separated IDs:

```bash
node apps/night-shift/src/cli.ts record --shift night-1 --target cachetools --batches "$BATCHES" --out shifts/judge
```

The default configuration is `shifts/<shift>.json`; pass `--config <path>` if it has another
name. The recorder reads in night order, tests every patch against the selected predecessors,
and only carries merged changes forward. If a batch cannot be applied, include the missing
earlier edits or omit that batch. The output is a one-commit `base.bundle` (including the
library license) and `recording.json`. No Witness verdict is replayed. A null review or gate
means that answer was not available. The next `pnpm judge:plug --fresh` uses these files.

The initial recording came from a detached copy, not a running shift. This archive layout has
`events.jsonl` ending at a complete record and `<target>/{repo.git,state.sqlite}` in one
private directory, without a shift lock or common database. Only finished records are eligible.
The original journal kept the picks, not the Dispatcher text; `briefSource: selection` marks
these reconstructions. New shifts keep accepted answers privately for export.

```bash
node apps/night-shift/src/cli.ts record --shift sample --target sqlparse --batches grouping-afdd4c03,statement_splitter-7dbb6a1c,aligned_indent-44480061,cli-b3cfc1b2,statement_splitter-161e1f7b --out shifts/judge
```

For the ordinary CLI, set a target's `recordings` to `shifts/judge/recording.json` instead of
an array of scripted answers. Use matching target settings from the recording. Run `uv sync
--frozen` inside `witness/` first. The same Omega graph uses the real Witness and a supervised
patch writer; the judge command additionally displays progress, manages cold restarts and
compares per-attempt start records and branch reflogs, PR openings and base `Batch:` trailers.
A missing or unexpected effect fails the comparison, even if the totals match. Only a writer
that started during an interrupted edit can account for an extra run.
