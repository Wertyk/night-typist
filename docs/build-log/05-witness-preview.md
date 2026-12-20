# 05 · Witness: preview and source roots

Implemented with Tirion.

## Why

In a rehearsal with the night model 2 of 8 batches were certified at the first attempt. The Typist had no way to check its work: it
looked for mypy, tried to install it, and the run ended there. With a script that runs the Witness on uncommitted work, 8 of 8 other
batches were certified at the first attempt. That script becomes a command.

## 1. `witness preview`

```
witness preview --file boltons/mathutils.py [--repo .] [--base HEAD] [--min-python 3.7] [--tests tests] [--python-path src]
```

Judges the uncommitted state of `--file` against `--base` by the same rules as `certify`, and changes nothing in the repository. It
works on a temporary copy with a temporary commit, never on the checkout itself. Other changed files count as a scope violation, as they
would after the commit.

The output is text for the author of the change, not JSON: `CERTIFIED`, `REJECTED`, `NEEDS HUMAN` or `NOTHING CHANGED` on the first line,
then one line per reason with function and line. The last line says that this is a preview and that the commit is judged again. Exit
codes as for `certify`; nothing changed is `1`. There is no option that prints a certificate.

It has to work inside a sandbox: write access to the checkout and the temporary directory only, no network, an empty `HOME`, and a
`PATH` without the virtual environment. So run mypy, pytest and the recorder with `sys.executable -m ...`, never by looking them up in
`PATH`. The same goes for `certify`. Test it with such an environment, started by the absolute path of `.venv/bin/witness`.

## 2. Source roots

`certify`, `preview` and `survey` work for libraries with their code in `src/`:

- `--python-path` (repeatable, default: the root of the checkout) sets what is importable; mypy and the recorder derive the module name
  from it: `src/cachetools/keys.py` is `cachetools.keys`.
- Tests may live inside the package (`toolz/tests`) and in several places: `--tests` is repeatable.
- A library that is not installed must still work. `toolz` has a test that asks for its installed version; it fails on both sides and is
  not the change's fault.

Try it on real libraries. Clones are in `~/Projects/night-typist-spike/libs` (`sqlparse`, `toolz`, `cachetools`, `jmespath.py`,
`python-sortedcontainers`); copy them, do not change them. For each one, a correct hint on one function is certified and a wrong one is
rejected. Write down the options each library needs in this file, as a table.

### Rehearsal results

Ran the absolute `witness/.venv/bin/witness preview` from each disposable copy with no network, an empty `HOME`, no virtual
environment on `PATH` and writes confined to the copy and temporary directory. No library was installed. Each pair added
`from __future__ import annotations` after the module docstring, if present. The return type shown was `CERTIFIED` (0);
changing just that return type to `str` was `REJECTED` (1) by both mypy and runtime evidence in all five cases.

| Library (revision) | `--file` | Other options used | Function and certified return |
| --- | --- | --- | --- |
| sqlparse (`7d5bbe3`) | `sqlparse/utils.py` | `--min-python 3.10` | `split_unquoted_newlines(stmt: object) -> list[str]` |
| toolz (`451af60`) | `toolz/utils.py` | `--min-python 3.9 --tests toolz/tests --tests toolz/sandbox/tests` | `raises(err, lamda) -> bool` |
| cachetools (`e1d6511`) | `src/cachetools/keys.py` | `--min-python 3.11 --python-path src` | `hashkey(*args: object, **kwargs: object) -> tuple` |
| jmespath.py (`2812594`) | `jmespath/ast.py` | `--min-python 3.9` | `current_node() -> dict` |
| python-sortedcontainers (`3ac3586`) | `src/sortedcontainers/sortedlist.py` | `--min-python 3.7 --python-path src` | `SortedList.__len__(self) -> int` |

Paths are relative to the checkout. The default source root is `.` and the default test directory is `tests`; explicit
options replace those defaults. `survey` matches checkout-relative globs within the source roots and validates any explicit
`--tests` paths without running tests. The `toolz` version test stays in the run and fails on both sides. For sortedcontainers,
3.7 is the Witness default and the first version supporting the future import, not a claim about earlier Python versions.

## 3. Leftovers from SonarQube

S3776 in `core/names.py:168` and `:227` (17, 15 allowed) and S1110 in `cli.py:347`.

`pnpm check:all` passes, coverage of `witness/src` at least 90%, tests first. Do not commit.
