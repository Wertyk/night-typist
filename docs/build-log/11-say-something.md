# 11 · A hint has to say something

Implemented with Tirion.

## What we measured during the first night

`Any` is a hint that checks nothing. Share of the hinted places that say `Any`: sqlparse 2%, toolz 41%, cachetools 50%. Compared with typeshed, cachetools has 23 places where
both sides could be definite: 9 the same, and all 14 others are `Any` in `keys.py` where people wrote `Hashable`. Every one of these changes is harmless and certified. Many of them are also useless.

And the report could not say so: `any_count` misses `from typing import Any as _Any`, so `sqlparse/utils.py` with five of them counted 0.

With the same model, the same functions and another brief (`.local/review/any-experiment.py`, variant B; results in `any-result.txt`): 75 places in seven groups from cachetools, toolz and boltons, all certified, none says `Any`.

## 1. Witness: count right, and say where

- `any_count` follows bindings: aliases, `typing.Any`, `import typing as t`, `typing_extensions.Any`, aliases defined in the module (`_Value = Any`).
- Each function in the certificate gets `any_places`: the parameters and `return` whose hint contains `Any`; and the certificate `new_any_places`, those that this change added (`qualname.place`). Additive; the Zod
  schema accepts certificates without them.
- **Unknown names.** A hint with a name that the module does not define (`-> Any` while the file has `Any as _Any`) ends today as "witness failed: the recorder and the plain test run saw different failures", and the batch goes to a human. It is an
  error of the change: `rejected`, code `unknown_name`, "`Any` is not defined in this file; it is imported as `_Any`", before the recorder runs. In quoted hints too.

## 2. `preview` gives advice

When the verdict is `CERTIFIED` and the change added hints with `Any`, `preview` names them and says what to try. The verdict and the exit code stay. The wording that worked in the experiment is in the script (`ADVICE`, `B`); adapt it like this:

- `object` is for **parameters** that are only passed on, stored, compared or printed. As a **return** type `object` is worse than `Any` for the user of the library, who can do nothing with the value: use a TypeVar, or keep `Any` and say why.
- `Hashable` for keys and members of sets; a TypeVar when the same kind of value goes in and out; `Callable[[_K], _V]`, `Mapping[_K, _V]`, `Iterable[_T]` with their item types instead of bare containers.
- `preview` also names new hints with a return of `object` and bare generics (`dict`, `list`, `Callable` without parameters).

## 3. The crew

- The Typist's brief (`typist-brief.ts`) gets these rules in as few lines as possible, and asks for `ANY qualified.name.place: reason` for each `Any` that stays, like `OMITTED` today. Until the preview has no remark, or each remaining place has its line.
- The reasons go into the attempt, the pull request ("Kept as Any on purpose: ...") and the ledger. A missing reason is no failure; it is counted.
- It must never lose a certified change: if trying to get rid of `Any` ends in a rejection or in the time limit, the last certified state counts. Let `.typist/check` keep a copy of the last certified file in the room, and let the adapter fall back to it when the
  final state is not certified.

## 4. The report

- "How far to trust this" says in one sentence how many of the new hints say `Any`, and how many of those with a reason: "31 of 372 new hints say `Any`, which checks nothing; for 22 the crew says why." Counted from the certificates, aliases included; for older certificates, from the
  file at the merged commit in the shift's clone.
- **A second opinion.** A target in the shift configuration may name published stubs: `"stubs": { "package": "types-cachetools", "version": "7.0.0.20260713", "sha256": [...] }`, for boltons, cachetools, jmespath.py and python-sortedcontainers (versions and hashes
  are in `08-second-opinion.md`). `cli.ts second-opinion --shift <id>` runs after a shift: downloads them into `.local/stubs/`, never into an environment, runs `witness compare` from the base of the plan to the last merge, and writes `runs/<shift>/second-opinion/<library>.json`. `report` then adds a
  paragraph: "People have written types for this library too. The crew never saw them tonight (the model may have, in training). Both are definite in 42 places: 34 the same, 4 wider, 2 narrower, 2 different. Where they know better: `FilePerms.from_path` takes more than `str`." At most three examples, chosen by what
  a maintainer can learn; the rest in the ledger.
- `witness compare` gets the verdict `gave_up` for places where ours contains `Any` and theirs is definite. They are not "different", and they count against us in the sentence.
- During a shift nothing may look at the stubs. `doctor` fails if a stub package for a target is installed where `certify` runs.

## 5. Leftovers of SonarQube on main

typescript:S7721 in `morning-format.ts:64`, S6594 in `witness-cli/index.ts:87`, python:S9073 in `tests/test_imports.py:31`, `test_matrix.py:86`, `:160`, `:212`, `test_survey.py:74`.

## Done when

- The counts for `.local/review` are right: at the tips of the `sqlparse`, `toolz` and `cachetools` forks a separate count gave 6 of 339, 69 of 169 and 191 of 381 places with `Any` (parameters and returns, `self` without a hint not counted). Explain any difference.
- The experiment script with the new brief and the new `preview` instead of its own advice: at least 7 of 8 groups certified, at most 5% `Any`, no `object` as a return type, no bare generics. It calls the night model through Ollama, about 20 minutes for one variant, one run at a time. Put both
  tables here.
- `pnpm check:all`, `pnpm judge:plug --auto 2`, coverage of new code at least 90%, tests first, SonarQube's MCP server clean on every changed file. Documentation without home directories or user names. Do not commit.

Another build finishes recovery at the same time (`apps/night-shift/src/{actions,crew,index,night,workflow,local}.ts`, `morning-recovery.ts`, `failures.ts`): keep changes there small. A live shift runs on this machine: leave the live checkout alone, never stop processes you did not start, one heavy run
at a time.

## Results

### How many hints say `Any`?

Count each annotated parameter or return once, even if its type contains several occurrences. Use the shift's source globs, not tests or local variable annotations. The Witness signature counts agree with the independent counts, including the five aliased uses in `sqlparse/utils.py`.

| Fork | Tip | Independent | Witness | Share |
| --- | --- | ---: | ---: | ---: |
| sqlparse | `2ea3c0a` | 6 / 339 | 6 / 339 | 1.8% |
| toolz | `dd54567` | 69 / 169 | 69 / 169 | 40.8% |
| cachetools | `4c6bbe9` | 191 / 381 | 191 / 381 | 50.1% |

### Eight groups with the new brief

The local driver (`.local/review/run.mjs`) used the eight groups and base selection from `any-experiment.py`, one at a time. Nested Tirion could not acquire its file-edit lock, so the driver passed the production brief and source directly to the night model (`deepseek-v4.1-flash:1214-cloud`) through Ollama and applied its exact replacements. Feedback came from the room's real `.typist/check`, not the experiment's advice. The last column of evidence was a fresh Witness preview after keeping the last certified file, not a published commit.

| Library / base | File | Hinted | Blank | `Any` | Returns `object` | Bare | Final preview |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| cachetools `19a3a05` | `keys.py` | 9 | 0 | 0 | 0 | 0 | certified |
| cachetools | `__init__.py` | 10 | 1 | 0 | 0 | 0 | certified |
| toolz `187a92e` | `dicttoolz.py` | 1 | 10 | 0 | 0 | 0 | certified |
| toolz | `itertoolz.py` | 11 | 1 | 0 | 0 | 0 | certified |
| boltons `cbb0dd4` | `iterutils.py` | 16 | 0 | 0 | 0 | 0 | certified |
| boltons | `cacheutils.py` | 10 | 1 | 0 | 0 | 0 | certified |
| boltons | `dictutils.py` | 9 | 0 | 0 | 0 | 0 | certified |
| boltons | `funcutils.py` | 5 | 0 | 0 | 0 | 0 | rejected |
| **Certified groups only** | | **66** | **13** | **0** | **0** | **0** | **7 / 8** |

That is 0% `Any`, but nine fewer accepted hints than variant B. Ten of the thirteen blanks were in `dicttoolz.py`. `funcutils.py` had a name collision and also reads annotations at runtime. Its five hints are not counted as accepted.

### Running the second opinion

After the shift has finished, run these from the project root:

```sh
node apps/night-shift/src/cli.ts second-opinion --shift <id>
node apps/night-shift/src/cli.ts report --shift <id>
```

For an older shift without saved pins, supply `--config shifts/night-1.json` or the matching configuration. The first command checks wheel hashes, unpacks each wheel under `.local/stubs/` without dependencies, and compares the plan base to the last merge in a disposable checkout. The second reads `runs/<id>/second-opinion/*.json` and rebuilds the page and ledger. Neither the Typist nor the certifier is given a stub directory.

With a finished-shift fixture using the real cachetools history (`19a3a05` to `4c6bbe9`) and the pinned wheel, the command found 9 matches, 14 `gave_up`, 64 open and 294 missing. All 14 places formerly called different are now charged to the crew for using `Any` where the stub was definite.

## Review: where the `Any` came from

The night's Typist did not choose most of its `Any` itself. The Dispatcher, which sees the names, lines and complexity of the functions but **no code**, writes a brief, and the brief is appended to the Typist's
instructions. Real briefs of the night: "if no alias exists, declare one locally such as `Node = Dict[str, Any]`", "`__getitem__(key)->Any`, `get(key, default=None)->Any`", "Keep annotations minimal and permissive
(Any/object/TypeVar)", "add no docstrings beyond a one-line summary", "run the existing parser tests".

Measured with the night model on the eight groups of `.local/review/any-experiment.py`, through Tirion, one run each:

| Variant | Hinted places | With `Any` |
|---|---:|---:|
| old brief, no dispatch notes | 80 | 8 (10%) |
| old brief **with the Dispatcher's notes** (same model, same instructions, same facts) | 83 | 22 (26%); toolz and cachetools 20 of 43 (47%), as in the night |
| new advice, no notes | 79 | 0 |

## Final round

1. **The Dispatcher chooses, it does not prescribe.** It cannot see the code, so it must not suggest types, signatures, imports, aliases, docstrings or commands. Its note says in at most 50 words why this batch now and what to watch, from the facts it has: complexity, open
   SonarQube issues on those lines, whether the file has tests or readers of annotations, batches of the same file that failed before. Say so in its instructions, give it these facts as data, and check the note in code: no backticks, no `->`, no `Any`, `Optional`, `Union`, `Dict`, `List`,
   `typing`, `TypeVar`, no "docstring", no command. On refusal it gets the reason once; then the standard note. The journal keeps the refused note. The same check for the Reviewer only where it would prescribe what nobody verified: it may name a type that the Witness or mypy reported.
2. The Typist's brief puts the dispatch note after the rules, under "Why this batch", and says that the rules above win.
3. Tests for both. `analyze_code_snippet` of the sonarqube MCP server on every file this branch changes, fix what it finds. `pnpm check:all` once, `pnpm judge:plug --auto 2` once.

I will run the experiment through real Tirion myself afterwards; do not start Tirion from inside Tirion. Do not write the README's submission section, I write it. Do not commit.

## The experiment, repeated

The table in "Review: where the `Any` came from" was one run per variant, and the old brief alone turned out to vary a lot. After the first night each variant ran up to five times with
the night model through Tirion, on the same eight groups (`.local/review/any-experiment.py`), 1,528 requests in all:

| Variant | Runs | `Any` in all places | Per run | toolz and cachetools |
|---|---:|---:|---|---:|
| old brief, no dispatch notes | 5 | 77 of 400 (19%) | 10%, 30%, 38%, 0%, 16% | 31 of 200 (16%) |
| old brief with the Dispatcher's notes | 4 | 68 of 327 (21%) | 27%, 16%, 12%, 29% | 51 of 167 (31%) |
| new advice, no notes | 5 | 2 of 389 (0.5%) | 0%, 0%, 0%, 0%, 3% | 2 of 193 (1%) |

So the Dispatcher's notes made it worse in toolz and cachetools, but they were not the whole story: the old brief alone was erratic. The new advice is what made the difference, in every run. 7 of 8
groups were certified in every run of every variant; `boltons/funcutils.py` reads annotations at run time and is rejected each time.
