# 02 · Witness, review round

Review of the first version. Fixes made with Tirion.

The reviewer wrote 30 changes against a demo module before seeing the code: honest ones, cheats and wrong hints. The Witness
judged 27 correctly. It certified three changes that it had to reject. Two causes, both serious:

1. **It certified without evidence.** `certify` without `--tests` skipped the tests and the runtime evidence and still said
   `certified`. The brief was unclear: the option has a default, `tests`, it does not switch the check off.
2. **Code in the `else` of `if TYPE_CHECKING:` runs, and it was accepted.**

   ```python
   if TYPE_CHECKING:
       from typing import List
   else:
       math.pi = 3
   ```

## Fix, tests first

1. `--tests` defaults to `tests`. A missing test path is exit `2`.
2. Make the safe outcome structural: `certified` is possible only when every check ran and has the status `passed`. Build the
   verdict in one pure function that takes the checks and the reasons. A `skipped` check, a missing check or an unknown status
   can never lead to `certified`. Test that function directly.
3. An `if TYPE_CHECKING:` with an `else` or `elif`, or one whose test is anything but the plain name imported from `typing`
   (a module that defines its own `TYPE_CHECKING = True`, for example), is `logic_changed`.
4. The recorder keeps a stack per thread. A suspended generator leaves its entry on the stack, so with two interleaved
   generators a violation lands on the wrong function, and an abandoned generator is never popped. Match violations to the
   frame object that was being checked instead, and cover: two interleaved generators of which one breaks its hint, an
   abandoned generator, recursion, a coroutine.
5. The recorder ignores pytest's exit code. It must run the same tests as the plain run, doctests of the module included, and
   if its set of failures differs from the plain run, the Witness failed: exit `2`. No tests collected is exit `2` as well.
6. A function counts as `witnessed` only if it returned or yielded at least once. Leave `<module>` and class bodies out.
7. Coverage of `witness/src` is 75%, the brief asks for 90%, and the SonarQube gate needs 80% on new code. The recorder runs in
   a subprocess, so measure it there: coverage.py has `patch = ["subprocess"]`. Do not exclude files.
8. After any run, also a failed one, the checked repository has no new files, `__pycache__` included. Test it.

## Done when

`pnpm check:all` passes with at least 90% coverage of `witness/src`. Do not commit. Do not weaken a check.

# Second round

All eight points are fixed and the first 30 cases are judged correctly. A second set of 27 meaner cases found two more problems, and
SonarQube turned the gate of pull request 3 red. The branch protection on `main` blocks the merge until all of this is fixed.

## 1. SonarQube

**The gate fails on security** (S8707, `checks/_recorder_runner.py:240`): the runner writes its result to a path that it takes from
its command line. Whoever controls the arguments can write anywhere. Do not validate the path, remove it: the runner hands its result
to the parent without naming a file. Its other arguments stay, but they must lead to files inside the checkout, symbolic links
resolved; anything else is an error of the Witness.

The other 24 issues, fix them all:

| Rule | Where |
|---|---|
| S3776 cognitive complexity | `cli.py:249` (19), `core/diff.py:64` (18), 15 allowed. Split by meaning, do not just move code |
| S8786 slow regular expressions | `mypy_check.py:18`, `pytest_check.py:22` |
| S8495 tuples of different length | `core/diff.py:28` |
| S4144 identical functions | `_recorder_runner.py:93`, `core/annotations.py:40` |
| S1172 unused parameters | `_recorder_runner.py:36` (two), `:109`. Where pytest or typeguard prescribe the signature, pytest allows leaving out hook arguments |
| S8513, S9454 | `git.py:59`, `cli.py:371` |
| S9073 composite assertions | `test_cli.py` 79, 219, 228, 383; `test_runtime.py` 29, 49, 66, 83, 106, 134, 159, 199 |

## 2. Holes

1. `from typing import *` is certified. It can bind any name. Reject every star import, also from `collections.abc` and inside a
   `TYPE_CHECKING` block.
2. Messages are the only thing the author of the change gets to see, and two of them do not help:
   - a wrong yield type gives "the tests passed a None where the hint requires" and then nothing. Say what was yielded, by which
     function and what its hint says. The same for values sent into a generator and for coroutines;
   - `mypy_error` has no function. Fill in `line` and the enclosing `function` from mypy's output.
   Read every message once as its receiver would. "returned an int, but the hint says str" is right, "the tests passed" is wrong for a
   return value.

## 3. `witness survey`

The crew needs to know what there is to do:

```
uv run --project witness witness survey --repo <dir> --files 'boltons/*.py' [--files ...]
```

prints one JSON object for the checked out commit, files sorted by path, functions in source order:

```json
{ "schema_version": 1, "sha": "<head>",
  "files": [{ "path": "boltons/mathutils.py", "content_hash": "<sha256>", "reads_annotations": false,
              "functions": [{ "qualname": "Bits.as_int", "line": 225, "annotated": false, "complexity": 1 }] }] }
```

- `annotated`: every parameter except `self` and `cls` and the return value have a hint, the same rule as in the certificate.
- `complexity`: a simple count of branches is enough, it only helps to order the work.
- `reads_annotations`: what `core/readers.py` already detects for the whole file, independent of a change, including a file that calls
  `exec`, `eval` or `compile`: adding the future import there always needs a human.
- Nested functions are left out: they are typed together with the function around them.
- Files that do not parse are listed with `"error"` instead of functions. Globs stay inside the repository. No files found is exit `2`.

## Done when

`pnpm check:all` passes, coverage of `witness/src` is at least 90%, tests first for everything new. Do not commit. Do not weaken a
check, do not add `noqa` or `NOSONAR`.

# Third round

The second round was started and stopped halfway. Check which of its points are done, finish the rest (`witness survey` does not exist
yet), and add the following. It comes from a rehearsal on real modules of boltons.

## 1. A certified change could break Python 3.7 to 3.13

The Witness runs on Python 3.14, where hints are evaluated lazily. Python 3.7 to 3.13 evaluate them when the module is imported. A hint
that names a class defined further down, or writes `int | None`, works here and raises an error on import there. In the rehearsal this
happened with `boltons/statsutils.py`: `func: Callable[[Stats], Any]` before `class Stats`.

With `--min-python` below 3.14, a change that adds or changes a hint is certified only if the new file has
`from __future__ import annotations`. Otherwise `rejected` with the code `missing_future_import`, naming the first hint it concerns and
where the import belongs. From 3.14 on it is not needed. Private `TypeVar` lines and everything else outside hints are still evaluated
at import: what `--min-python` does not support there stays rejected.

## 2. A broken module is the change's fault, not an error of the Witness

The same change ended with exit `2`, because the recorder could not import the module. If the module imports in the base version and not
in the new one, in the plain run or under the recorder, that is `rejected` (`import_failed`) with the last line of the traceback.
Exit `2` stays for cases where the base does not work either.

## 3. Messages that the Typist can act on

For the common mypy codes add one sentence that says what is allowed here:

- `var-annotated`: give the assignment a hint and keep its value, for example `_pq: List[Any] = []`;
- `arg-type`, `return-value`, `assignment`: widen or correct the hint of the named function; the code itself must not change;
- `name-defined`: import the name from `typing` or `collections.abc`, or inside `if TYPE_CHECKING:`;
- anything else: if hints alone cannot satisfy it, leave out the hint that causes it.

All of it tests first. The limits of the second round still apply.
