# 02 · Witness

See [09 · Witness holes](09-witness-holes.md) for the strengthened rules and replay results.

Implemented with Tirion.

## Goal

A deterministic command that decides whether a commit changed nothing but type annotations in one file of a Python
repository. It uses no language model. If it certifies a commit that changed behaviour, the whole project is worthless, so
when in doubt it must not certify.

## Interface

```
uv run --project witness witness certify --repo <dir> --base <sha> --head <sha> --file <path> [--min-python 3.7] [--tests tests]
```

Prints one JSON certificate to stdout, diagnostics to stderr. Exit codes: `0` certified, `1` rejected, `3` needs a human,
`2` the Witness itself failed. A crash, a timeout or a missing tool is always `2`, never `0` or `1`.

`--repo` must be a clean checkout whose `HEAD` is `--head`; otherwise exit `2`. The Witness never changes the repository: no
stash, no checkout, no files left behind. Where it needs the base version, export it to a temporary directory.

Certificate fields: `schema_version`, `verdict` (`certified | rejected | needs_human`), `file`, `base_sha`, `head_sha`,
`ast_sha256` (of the stripped tree), `file_sha256`, `min_python`, `functions` (`qualname`, `line`, `annotated` = every
parameter except `self`/`cls` and the return, `witnessed`), `checks` (`name`, `status` = `passed | failed | skipped`),
`reasons` (`code`, `message`, `line`, `function`), `tools` (versions). Every `message` must tell the author of the change
what to do, without knowing how the Witness works.

## Structure

- `witness/src/witness/core/`: pure functions over source text and ASTs. No I/O, no subprocess.
- `witness/src/witness/checks/`: git, pytest, mypy, the runtime recorder.
- `witness/src/witness/certificate.py` and `cli.py`.

pytest, mypy and typeguard become runtime dependencies. Repository tests run with the Witness's own interpreter and
`PYTHONPATH` set to the checkout.

## Rules

**Scope.** The diff between base and head touches exactly `--file`. Anything else, including new, deleted or renamed files
and mode changes, is `rejected`.

**Same program.** Remove annotations from both versions and compare the trees (`ast.dump`, without positions):
- parameter annotations, return annotations; `AnnAssign` with a value becomes `Assign`;
- `AnnAssign` without a value that is not in the base is `rejected` (`bare_annotation`): it makes a name local, or adds a
  dataclass field;
- allowed additions, all at module level:
  - `from __future__ import annotations`;
  - `from typing import ...` and `from collections.abc import ...`, only names that exist in `--min-python`
    (`unavailable_import`);
  - one `if TYPE_CHECKING:` block that holds only imports;
  - `_Name = TypeVar("_Name", ...)`, private, the same name on both sides;
- an added name must not already be bound or used anywhere in the base file, at any scope, nor be a builtin
  (`name_collision`);
- anything else that differs is `logic_changed`. Report the first differing function and line.

**Comments.** The list of comments, read with `tokenize`, is identical in both versions. This rules out `# type: ignore`,
`# noqa` and `# type:` comments (`comment_changed`).

**Dishonest hints.** An added `cast`, and an explicit `Any`, are findable: `cast` is rejected through the tree comparison;
count `Any` in the certificate as `any_count`, but do not reject it.

**Syntax.** The new file parses with `feature_version` set to `--min-python`.

**Runtime readers: `needs_human`.** Code that reads annotations while it runs can change behaviour even when the stripped
trees match. Detect them in the AST, not by searching text:
- `__annotations__`, `get_type_hints`, `getfullargspec`, `signature` (from `inspect`), `get_annotations` used anywhere in the
  file;
- `exec`, `eval` or `compile` called in the file when the change adds `from __future__ import annotations`, because the
  compiled code inherits the future flag;
- a class whose annotations changed and that is a `dataclass`, an attrs class, `NamedTuple`, `TypedDict`, `Protocol` or a
  pydantic model; a function whose annotations changed and that is decorated with `singledispatch` or `<name>.register`.
A rejection wins over `needs_human`.

**Tests.** `pytest <tests> --doctest-modules <file>` on head. If anything fails, run the same on base: a failure that base
also has is not the change's fault. A new failure is `rejected` (`tests_failed`) with the test id.

**mypy.** Run with `--check-untyped-defs` on base and on head, and compare errors without line numbers. With that flag, an old
problem inside a function body shows up on both sides instead of being blamed on the new annotation. A new error is
`rejected` (`mypy_error`) with mypy's message and line. Use an isolated cache directory and ignore the repository's own mypy
configuration.

**Runtime evidence.** Run the tests with typeguard's import hook on the target module, but record violations instead of
raising (`typeguard.config.typecheck_fail_callback`), so the tests behave as they always do. Use `sys.monitoring` to see
whether the call then returned or raised:
- the function returned: it accepted a value the hint forbids, so the hint is wrong. `rejected` (`hint_contradicted`), with
  the function, parameter or return, the hint, the type of the value and the test id;
- the function raised: it refused the value itself, so the hint is right. Tests that check error handling do this on
  purpose, for example `Bits.from_hex(None)`.
- Recursion, generators and coroutines must be matched to the right frame. For a generator, a yield counts as accepted.
- `witnessed` is true for a function that returned at least once under this run.
Tests run twice in total: once plain for the verdict on tests, once with the recorder.

## Tests first

For every rule: one change that passes and one that fails. Build small git repositories in `tmp_path`. Besides the rules
above, cover: async functions, decorators, nested functions, class bodies, positional-only and keyword-only parameters,
`*args`/`**kwargs`, a changed default value, a changed docstring, a reordered function, an annotation that shadows a builtin, a
`TYPE_CHECKING` block with a statement that is not an import, a dirty checkout, a wrong `--head`, a syntax error in the new
file, a test run that times out.

Coverage of `witness/src` stays at 90% or more. `pnpm check:all` passes. Update `AGENTS.md` with one line on how to run the
Witness. Do not commit. Finish with the decisions this brief did not settle.
