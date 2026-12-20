# 09 · The Witness certified things it should not have

Implemented with Tirion.

## What happened

We asked for an independent correctness review of the Witness before the main night. It found twelve changes that behave differently at run time and were still
`certified`. All twelve were reproduced by hand. The review and its scripts are in `.local/review/` (`report.md`; `python3 .local/review/repro.py <case>`; they need
Python 3.11 to 3.14, which uv provides).

None of them occurs in the 43 changes the crew had merged by then: a separate script looked for each pattern in each commit, and sqlparse's own tests pass
on 3.10 to 3.15. That was luck and a well-behaved model. The certificate has to hold without either.

| Case | Change | Effect |
|---|---|---|
| `bare` | `x: int` without a value inside a function | `x` becomes a local variable: `UnboundLocalError` |
| `memory` | `TypeVar("_T", bound=memoryview[int])` | import fails on 3.11 to 3.13 |
| `eager` | the future import over an existing `Annotated[int, track()]` | the call no longer happens on import |
| `td` | the future import over a `TypedDict` with `NotRequired` | `__required_keys__` changes |
| `dc`, `conditional_dc` | a field annotation in a dataclass imported under an alias, or inside `if True:` | constructor changes |
| `sig`, `dec` | `inspect.signature` under an alias; an imported decorator that reads signatures | results change |
| `reg` | `render.register(handler)` of `singledispatch` | dispatch changes |
| `collide` | a new import is seen by `globals().get("List", 1)` | result changes |
| `doc` | the future import before the docstring | `__doc__` is `None` |
| `enc` | the future import before the encoding declaration | string constants change |

## Rules, not patches

Twelve special cases would leave the thirteenth. Close the classes:

1. **What may be added.** Exactly: annotations of parameters and returns; an annotation on an assignment that already has a value; imports for hints, also under
   `if TYPE_CHECKING:`; `TypeVar` and alias definitions as today; the future import. Everything else is a change of logic. In particular a declaration without a
   value is never added, removed or moved: in a function it changes the scope, in a class or module it changes `__annotations__`.
2. **Same meaning of the source.** Compare the raw blobs: detected encoding, line endings, BOM, effective docstrings of module, classes and functions, position of the future
   import. `checks/git.py` must not decode before that.
3. **Import it for real, everywhere.** For each Python from `--min-python` to 3.14, import the module at base and at head in a fresh interpreter and compare: imports or the
   same error, the public names and their types, class `__dict__` keys, dataclass fields, `NamedTuple` and `TypedDict` key sets, `__slots__`, `__doc__`. Differences in
   `__annotations__` are expected, and new typing names in the namespace as well. Interpreters come from uv; run them without network and without a user site. If one is missing, the verdict is
   `needs_human` with the reason "could not import on 3.x", never a silent skip; `witness survey` reports the available versions so that `doctor` can warn before the night. Add the versions that
   were really imported to the certificate. Budget: 3 s in total on a laptop, so run them in parallel.
4. **Postponing what was there.** When the future import is new and the module already has annotations that are evaluated today, each of them must be free of effects: names,
   attributes, subscripts, constants, `|`. Anything with a call, and any `TypedDict`, `NamedTuple`, dataclass or attrs class with fields, goes to a human.
5. **Readers.** Resolve names through imports and aliases (`import inspect as i`, `from dataclasses import dataclass as d`, assignment to a local name). Look into conditional bodies. A decorator on a changed function is
   harmless when it is a known one from the standard library, or is defined in the repository and neither it nor what it calls in the same repository reads signatures or
   annotations; otherwise a human decides. `x.register(f)` with a changed `f` goes to a human unless `x` is clearly no `singledispatch`.
6. **New names in the namespace.** If the module, or a module of the repository that star-imports it, uses `globals()`, `vars()`, `locals()` at module level or `__dict__` to look up names, a new
   import goes to a human. A star import elsewhere in the repository must not receive a name that shadows something.
7. **Not stricter than needed.** Extending an existing import (`from typing import List` to `List, Optional`) is harmless and was rejected (`append`). Compare bindings, not statements.

`needs_human` is the right answer when something cannot be proven. `certified` must mean certified.

## Proof

- Every case of the review is a test with its repro, plus three variations each that the review does not contain. Case names stay in the tests.
- A property test: take real functions from the standard library, add correct hints, and for each certified result compare behaviour on two interpreters.
- **No flood of false alarms:** run the new `certify` over all crew commits in `.local/review/sqlparse` (every commit on `origin/master` whose subject starts with "Annotate" or
  "Add type hints", each against its parent, options from `shifts/night-1.json`). Put a table into this file: how many are certified, which are not and why. Each one that is not certified must
  have a reason that a maintainer would accept.
- Time per `certify` before and after, on sqlparse and boltons.

`pnpm check:witness` passes, coverage of `witness/src` at least 92%, tests first, SonarQube's defaults apply (cognitive complexity 15). If the certificate gets new fields, they are
additive and the Zod schema in `packages/adapters` accepts old and new ones. Update `docs/build-log/02-witness.md` only with a pointer to this file. The README gets a short section
"What the certificate proves, and what it does not". Do not commit.

A live shift runs on this machine: never write to `~/Projects/night-typist`, never stop processes you did not start. Other builds change `apps/` and `packages/application` at the same time: leave these alone.

## Replay results

The supplied `origin/master` snapshot ends at `68935de`, two qualifying commits later than the count in the review. I selected every reachable subject starting with `Annotate` or `Add type hints`, checked out each SHA separately in a disposable clone, and ran the full `witness certify` against its first parent and the path from `git diff --name-only`. Options from `shifts/night-1.json`: `--tests tests --min-python 3.10`, source root `.`. All five interpreters (3.10–3.14) imported both versions of every target.

| sqlparse path | Judged | Certified | Other verdicts / reason |
| --- | ---: | ---: | --- |
| `engine/grouping.py` | 11 | 11 | — |
| `engine/filter_stack.py`, `engine/statement_splitter.py` | 2 | 2 | — |
| `filters/reindent.py` | 6 | 6 | — |
| `filters/aligned_indent.py`, `filters/others.py` | 8 | 8 | — |
| `filters/output.py`, `filters/tokens.py` | 3 | 3 | — |
| `sql.py` | 8 | 8 | — |
| `cli.py`, `lexer.py`, `keywords.py` | 7 | 7 | — |
| **Total** | **45** | **45** | **None** |

### Time per `certify`

Median wall seconds on this Apple Silicon Mac, three alternating before/after pairs per target, same virtual environment and checkouts, comparing Witness `8695ad1` with this change. Each invocation includes mypy, plain tests and the recorder. The last column times just the new import stage separately, including both Git exports.

| Target and change | Before | After | Import stage |
| --- | ---: | ---: | ---: |
| sqlparse `68935de`, `sqlparse/sql.py`, Python ≥3.10 | 5.961 | 6.150 | 0.157 |
| boltons `cbb0dd4` + hints on `mathutils.clamp`, Python ≥3.7 | 5.302 | 5.497 | 0.109 |

For boltons I used a disposable preview of the configured fork with `float` parameter and return hints, the future import after the docstring, and `--tests tests`. Both targets previously certified. Now boltons returns `needs_human`: uv had 3.10–3.14, not 3.7–3.9. The available versions all imported both sides. The three-second budget is for the parallel import stage, not for the existing test runs.

### Evidence and limits

- `pnpm check:witness`: 328 tests passed, 93.89% combined statement and branch coverage of `witness/src`. The adapter bench's eight tests, TypeScript and Biome on the adapter changes also passed.

- `test_holes.py` runs the twelve named repros, at least three variants per case, and positive and negative `append` cases. The property test takes the actual source of `statistics.median`, `median_low` and `median_high`, adds hints, requires certification, then compares results, exceptions and input lists for all 364 lists of length 0–5 over `{-7, 0, 3}` on both 3.13 and 3.14.
- `uv python list` is offline and restricted to installed, managed CPython. It may reuse uv's interpreter inventory, never an import result. For the integration suite and judge recording, provision `uv python install 3.10 3.11 3.12 3.13 3.14` as in CI. The probe runs with `-IBS`, an empty environment, explicit source roots, Python network and subprocess calls blocked, and disposable exports. A missing or inconclusive probe cannot pass. An identical import error is an equal outcome, not a successful import. The optional schema-v1 fields are `available_versions` in the survey and `imported_versions` in the certificate. No change to the running supervisor is needed to read the old schema.
- This is evidence about the checked repository and the interpreter matrix, not a claim that arbitrary external readers or native code cannot observe the change.

### Proof after round 2

These runs supersede the missing-interpreter behavior and the boltons result above. A missing required interpreter is a Witness error (exit 2, no certificate). `survey` lists installed paths; `survey --min-python …` checks the shift's promised range. Doctor pins those paths for both the launcher and the crew. An explicit `--interpreter` inventory replaces uv lookup, never supplements it.

| Check | Result | `TMPDIR` | `HOME` |
| --- | --- | --- | --- |
| `pnpm check:witness` | 379 passed, Ruff and mypy clean, 93.88% combined statement/branch coverage | `$PWD/.local` | `~` |
| Vitest, `packages/adapters/test` plus the night-shift doctor tests, one worker | 45 passed | `$PWD/.local` | `~` |
| `pnpm check:witness`, then Vitest `packages/adapters/test` with one worker | 379 passed, 93.88% coverage; 29 adapter tests passed | `/var/folders/…/T/` | `~` |
| `.local/review/round3.py` | 18/18 expected; all three escapes now `needs_human` | `$PWD/.local` | `~` |
| Full `certify`, sqlparse `origin/master` through `68935de`, same selection as above | 45/45 certified, all five import pairs on every commit | `$PWD/.local` | `~` |
| Full `certify`, independent copies of all eight `re3-*` heads against `cbb0dd4` | 8/8 certified, explicit `--static-only 3.7` | `$PWD/.local` | `~` |
| Real generated `.typist/check` and then `certify`, boltons `mathutils.clamp` (`6a4a13d`) | Both certified; 3.8–3.14 imported, 3.7 static only | unset | empty disposable directory, `env -i HOME=… PATH=/usr/bin:/bin` |

For the Mac pass I cleared the shell's temporary-directory override and used `getconf DARWIN_USER_TEMP_DIR` for `TMPDIR` (unsetting it alone selects `/tmp` here). `PYTEST_DEBUG_TEMPROOT=$PWD/.local` kept pytest's retained fixtures in the worktree without redirecting the Witness's temporary exports. An initial attempt with `PYTEST_ADDOPTS=--basetemp=…` failed because the nested test runners inherited a parent of their checkout as their cleanup directory; the passing run used no such option.

The linked-path fixture exercises survey, certify, preview, AST comparison and import comparison with both the temporary directory and the checkout reached through symlinks with spaces. The empty-room test also checks that a partial inventory cannot fall back to uv. `pnpm check:types` and Biome on the changed files passed.

For boltons, `dictutils`, `fileutils`, `formatutils`, `setutils`, `socketutils`, `strutils` and `urlutils` imported on 3.8–3.14. `iterutils` (`96f152c`) had matching import errors on every probed version, so `imported_versions` was empty, not seven successes. The 3.14 baseline probe reported the offline guard's `PermissionError`. The first replay flagged `urlutils` because a cached property **writes** `obj.__dict__[key]`; that assignment does not look up a name. The final replay followed a regression test distinguishing a store from a read or augmented assignment.

## Review, round 2

All twelve cases of the review are closed, the 59 older cases still get the right verdict, and the 45 commits of the night are all certified. Then three things that the tests of this build
could not show, because they all ran with a temporary directory inside the project and the developer's own `HOME`:

1. **`certify` fails for every harmless change on a normal Mac.** `TMPDIR` is `/var/folders/...` there, a link to `/private/var/folders/...`. `compare_imports` compares a resolved path with one that is not:
   `witness failed: --file 'demo.py' resolves outside the checkout`. Every batch of the next night would have ended like that. Resolve the exported trees once where they are created. Add a fixture that runs the main
   paths (`certify`, `preview`, `survey`, `compare`) with a symlinked temporary directory, a symlinked repository path, and a path with a space.
2. **In the Typist's room `preview` always says NEEDS HUMAN**, "could not import on 3.11; check the uv interpreter". `HOME` is empty there, so `uv python list` finds nothing, and uv is not on `PATH` at all. Whoever
   prepares the room knows the interpreters: let `witness survey` print their paths, let the adapter hand them over explicitly (`--interpreter 3.11=/abs/path`, repeatable; with it, no lookup), and write them
   into the launcher `.typist/check`. `certify` in the crew gets the same ones, so that preview and certificate agree. Test with `env -i HOME=<empty> PATH=/usr/bin:/bin`.
3. **Three more ways to a wrong certificate** (`python3 .local/review/round3.py`, 18 cases, 15 right):
   - `__all__ = [n for n in dir() if ...]`: a new import is exported. `dir()` without an argument belongs to rule 6.
   - `inspect.getmembers(sys.modules[__name__])` and other ways to the module object (`sys.modules[__name__]`, `importlib.import_module(__name__)`, `__import__(__name__)`).
   - Another module of the repository reads the hints of the changed function (`demo.f.__annotations__`, `get_type_hints(demo.f)`, `signature(demo.f)`). A reader anywhere in the library (not in its tests) that can reach the changed file
     by import goes to a human when it names the changed function, class or module, or when it reads annotations of something it got as a parameter **and** the changed function is passed to it somewhere in the
     repository. Keep the number of false alarms low: run the 45 commits again, and the eight `re3-*` repositories in `~/Projects/night-typist-spike` (copy them).
4. **Python versions without an interpreter.** There is no CPython 3.7 for this machine; 3.8 and 3.9 are installed now. boltons promises 3.7, so every batch would go to a human. Add `--static-only 3.7` (repeatable): the operator accepts that this
   version is judged by the rules alone. It is never a default. The certificate carries `static_only_versions`, next to `imported_versions`. In the shift configuration: `"staticOnlyPython": ["3.7"]`, set for boltons in
   `shifts/night-1.json` and `shifts/boltons.json`, passed on by the adapter and the launcher; `doctor` fails when a promised version is neither available nor listed there. The README section on the
   certificate says it in one sentence.
5. The message "could not import on 3.11; check the uv interpreter and retry" reaches the Typist, who can do nothing about it. A missing interpreter is a fault of the machine: exit code 2 (error of the Witness), not a verdict about the change.

Write into the proof section what was run with which `TMPDIR` and `HOME`. `pnpm check:witness` and the adapter tests pass, and additionally once with `TMPDIR=/var/folders/...` (the system default, unset your override). Do not commit.

## Review, round 3: the wrong kind of careful

With the rules of this brief all 61 commits of the night in sqlparse and all 20 in toolz are certified again. In cachetools 4 of 16 go to a human: "`cachetools` looks up names dynamically and can see the new bindings". That is wrong. The file has

```python
copy.__dict__.update(self.__dict__)
self.__dict__.update(state)
```

and the change added `_LFU = TypeVar("_LFU", bound="LFUCache")` at module level. The dictionary of an instance does not contain the names of the module. `_dynamic_lookup` takes every `.__dict__` for a module's. In boltons
10 of 30 files have such a line, so a third of the next night would go to a human for nothing, and a maintainer who is asked for nothing stops reading.

- `X.__dict__`, `vars(X)` and `dir(X)` count only if `X` can be a module: an imported module, `sys.modules[...]`, the result of `import_module`/`__import__`, or a name whose value cannot be told and that is neither a parameter like `self`/`cls`, nor
  an instance or class of this module, nor a function. For a class the question is another one: did the change add names to **that class** or its annotations?
- A parameter that is a module in some call of the repository (`register(sys.modules[__name__])`) still counts.
- All 18 cases of `.local/review/round3.py` and all named cases stay as they are. Add both directions as tests: instance, class, module, module passed as an argument.
- Proof: the 16 commits of cachetools (`.local/review/cachetools`, each against its parent, options from `shifts/night-1.json`), and for `.local/review/boltons` one harmless hint **with a new TypeVar** in each file: table with the count per verdict, and the
  reason for each that is not certified. Each must be one a maintainer would accept.

Before you finish, run `analyze_code_snippet` of the `sonarqube` MCP server on each Python and TypeScript file this branch changes against `origin/main` (project `Wertyk_night-typist`; the server may need a moment after its start) and fix what it
finds at the cause. Then `pnpm check:witness` once. Do not commit.

### Proof after round 3

The Witness now checks whose namespace is read. In cachetools, `cls = type(self)` and
`copy = cls.__new__(cls)` make `copy` another instance. Neither side of the dictionary update
can see a module-level `_LFU`. Class dictionary reads are checked against changes to that
class's fields, not hints on its methods. A parameter is not automatically safe: the Witness
follows repository calls, including aliases, forwarded arguments and constructors.

I ran full `witness certify` calls one at a time in disposable copies under `.local`, using
`TMPDIR=$PWD/.local`, the normal `HOME` (`~`) and `shifts/night-1.json`. For cachetools I took
all `Annotate` / `Add type hints` subjects on the supplied `origin/master`, each against its
first parent, with `--tests tests --python-path src --min-python 3.11`. The snapshot contained
two more commits than the brief. Every pair imported on 3.11–3.14.

| Target | Judged | `certified` | `needs_human` | `rejected` | Witness error |
| --- | ---: | ---: | ---: | ---: | ---: |
| cachetools, first 16 (`5cf2a22` through `edb57b3`) | 16 | 16 | 0 | 0 | 0 |
| cachetools, later `1b169c1` and `0567f36` | 2 | 2 | 0 | 0 | 0 |
| boltons, all `boltons/*.py` at `cbb0dd4` | 30 | 27 | 2 | 1 | 0 |

For boltons, each of the 30 independent preview heads added the future import, `from typing
import TypeVar`, `_WitnessT = TypeVar("_WitnessT")` and one return hint. The function-free
`__init__.py` instead got `__version__: str` on its existing assignment. I used `--tests tests
--min-python 3.7 --static-only 3.7`. The first trial used overly broad `object` returns in
places where callers needed narrower types. I corrected the sample hints or chose an existing
method with a known return type (e.g. `__len__` → `int`) and reran the whole matrix. No tests
or target logic changed. Twenty-eight files imported on 3.8–3.14; `iterutils.py` again had
matching errors and no successful imports. `funcutils.py` was rejected before the import stage.

| File and hint site | Verdict | Reason |
| --- | --- | --- |
| `deprutils.py`, `DeprecatableModule.__init__` | `needs_human` | `deprecate_module_member` passes `sys.modules[mod_name]` to the constructor. It copies **the module's** dictionary into the wrapper, including any new bindings. |
| `namedutils.py`, `namedtuple` | `needs_human` | Both class factories use `exec` on generated source. They inherit the new annotations future flag. |
| `funcutils.py`, `inspect_formatargspec` | `rejected` | The existing file-wide collision check finds the future import's `annotations` in a parameter of that name. That check is conservative, not proof of shadowing. Independently, the file reads `__annotations__`, `signature` and `getfullargspec`, and compiles and executes generated code under the new flag. |

`.local/review/round3.py` returned **18/18** with no Witness errors. The adapter suite passed
32 tests with one worker; Biome on the adapter changes and `pnpm check:types` passed. After the
Sonar fixes, one `pnpm check:witness` run passed Ruff, formatting, mypy and **522 tests**,
including the named cases. Combined statement and branch coverage was **94.51%** (3,290/3,481).

For `Wertyk_night-typist` I invoked the installed SonarQube MCP server's `analyze_code_snippet`
tool in process, with complete file contents and separate `MAIN` / `TEST` scopes. The initial
scan against `origin/main` covered 29 Python and 13 TypeScript files. It found ten issues:
five overly complex functions, a duplicated literal, a probe swallowing process exits, an
unnecessary `async`, a redundant optional type and an ambiguous interpreter-path conversion.
After refactoring, a rescan still flagged two complex functions and a repeated instance marker.
The final results for all 42 files were clean. These were snippet analyses, not a hosted gate.
