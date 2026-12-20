"""Certification on older interpreters, including expressions that stay eager."""

from __future__ import annotations

from pathlib import Path

import pytest
from conftest import make_repo, run_certify

from witness.core import classify_addition, parse_source
from witness.core.names import import_bindings

_FUTURE = "from __future__ import annotations\n"


@pytest.mark.parametrize(
    "source",
    [
        "from typing import *",
        "from collections.abc import *",
        "if TYPE_CHECKING:\n    from unrelated import *",
    ],
)
def test_star_import_cannot_be_an_allowed_addition(source: str) -> None:
    node = parse_source(source, (3, 7)).body[0]
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_first_changed_hint_requires_future_even_after_unchanged_hints(tmp_path: Path) -> None:
    base = (
        '"""Stats helpers."""\n'
        "from typing import Callable, Any\n"
        "def setup(x: int): pass\n"
        "class C:\n"
        "    def run(self, func): return func\n"
        "class Stats: pass\n"
    )
    head = base.replace("func):", "func: Callable[[Stats], Any]) -> Any:")
    repo, old, new = make_repo(tmp_path, base=base, head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python=None)
    assert code == 1, err
    assert cert is not None
    reason = cert["reasons"][0]
    assert reason["code"] == "missing_future_import"
    assert reason["line"] == 5
    assert reason["function"] == "C.run"
    for part in ("func", "Callable[[Stats], Any]", _FUTURE.strip(), "docstring"):
        assert part in reason["message"]


@pytest.mark.parametrize(
    ("base", "head", "hint"),
    [
        ("def f() -> int: return 1", "def f() -> int | None: return 1", "int | None"),
        ("x = []", "x: list[int] = []", "list[int]"),
        ("class C:\n    x: int", "class C:\n    x: str", "str"),
        ("def f(*xs): pass", "def f(*xs: int): pass", "xs"),
        ("def f(x): return x", "def f(x: 'str'): return x", "str"),
        ("x: int = 1\nx = 2", "x = 1\nx: int = 2", "int"),
    ],
)
def test_future_rule_includes_changed_and_added_hints(
    tmp_path: Path, base: str, head: str, hint: str
) -> None:
    repo, old, new = make_repo(tmp_path, base=base, head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python="3.13")
    assert code == 1, err
    assert cert is not None
    reason = cert["reasons"][0]
    assert reason["code"] == "missing_future_import"
    assert hint in reason["message"]


@pytest.mark.parametrize(
    ("base", "head", "minimum"),
    [
        ("def f(x): pass", "def f(x: int | None): pass", "3.14"),
        (_FUTURE + "def f(x): pass", _FUTURE + "def f(x: int | None): pass", "3.11"),
        ("x: int = 1", "from typing import List\nx: int = 1", "3.11"),
        ("def f(x: int): pass", "def f(x): pass", "3.11"),
    ],
)
def test_no_new_future_needed(tmp_path: Path, base: str, head: str, minimum: str) -> None:
    repo, old, new = make_repo(tmp_path, base=base, head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python=minimum)
    assert code == 0, (cert, err)


@pytest.mark.parametrize(
    ("arg", "version", "allowed"),
    [
        ("bound=int | None", (3, 9), False),
        ("bound=int | None", (3, 10), True),
        ("bound=list[int]", (3, 7), False),
        ("bound=list[int]", (3, 9), True),
        ("bound=Optional[list[str]]", (3, 8), False),
        ("bound=typing.Literal[1]", (3, 7), False),
        ("bound=BaseExceptionGroup", (3, 10), False),
        ("bound=List[int]", (3, 7), True),
        ("bound='int | None'", (3, 7), True),
        ("default=int", (3, 12), False),
        ("infer_variance=True", (3, 11), False),
    ],
)
def test_eager_typevar_arguments(arg: str, version: tuple[int, int], allowed: bool) -> None:
    node = parse_source(f'_T = TypeVar("_T", {arg})', version).body[0]
    assert (classify_addition(node, set(), version) is None) is allowed


def test_import_bindings_respect_dotted_modules_and_ignore_relative_imports() -> None:
    tree = parse_source(
        "import collections.abc, typing as t\nfrom typing import List as L\n"
        "from .other import Relative\n",
        (3, 7),
    )
    assert import_bindings(tree) == {
        "collections": "collections",
        "t": "typing",
        "L": "typing.List",
    }


def test_aliased_import_checks_original_name_before_collisions() -> None:
    node = parse_source("from typing import List, Self as S", (3, 7)).body[0]
    assert classify_addition(node, {"S"}, (3, 7)) == "unavailable_import"
    assert classify_addition(node, {"S"}, (3, 11)) == "name_collision"


@pytest.mark.parametrize(
    "arg", ["get_bound()", "(obj := int)", "(int if condition else str)", "(int + str)"]
)
def test_typevars_are_not_an_arbitrary_expression_escape(arg: str) -> None:
    stmt = parse_source(f'_T = TypeVar("_T", bound={arg})', (3, 14)).body[0]
    assert classify_addition(stmt, set(), (3, 14)) == "logic_changed"


def test_future_does_not_postpone_aliased_typevar_bound(tmp_path: Path) -> None:
    body = "import collections.abc as abc\n"
    head = (
        _FUTURE + body + 'from typing import TypeVar\n_T = TypeVar("_T", bound=abc.Iterable[int])\n'
    )
    repo, old, new = make_repo(tmp_path, base=body, head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python="3.7")
    assert code == 1, (cert, err)
    assert cert is not None
    assert "TypeVar" in cert["reasons"][0]["message"]


def test_future_does_not_postpone_typevar_bound(tmp_path: Path) -> None:
    head = _FUTURE + (
        "from collections.abc import Iterable as Items\n"
        "from typing import TypeVar\n"
        '_T = TypeVar("_T", bound=Items[int])\n'
    )
    repo, old, new = make_repo(tmp_path, base="", head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python="3.7")
    assert code == 1, (cert, err)
    assert cert is not None
    assert "TypeVar" in cert["reasons"][0]["message"]
