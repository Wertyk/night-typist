"""A hint is counted once per signature place, not once per spelling."""

import ast
import json
from pathlib import Path

import pytest
from conftest import make_repo, run_certify

from witness.cli import main
from witness.core import any_count
from witness.core.hints import hint_delta

_FUTURE = "from __future__ import annotations\n"


def test_legacy_delta_uses_only_git_blobs(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    base = "import typing as t\ndef old(x: t.Any): pass\ndef f(x): return x\n"
    repo, _, head = make_repo(tmp_path, base=base, head=base.replace("f(x)", "f(x: t.Any) -> int"))
    (repo / "pkg/mod.py").write_text("not python!")
    assert main(["hints", "--repo", str(repo), "--file", "pkg/mod.py", "--head", head]) == 0
    assert json.loads(capsys.readouterr().out) == {
        "new_places": ["f.x", "f.return"],
        "new_any_places": ["f.x"],
    }


def test_uses_class_and_generic_names_but_not_strings_in_metadata() -> None:
    tree = ast.parse(
        "from typing import Annotated, Literal, Any\ntype A = list[Any]\ntype B = str\n"
        "class C[T]:\n    class D: pass\n"
        '    def f[U](self, x: Annotated[tuple[D, T, U, B], "metadata"], '
        'y: Literal["X"]) -> A: ...\n'
    )
    result = hint_delta(ast.parse(""), tree)
    assert result.new_any_places == ["C.f.return"]
    assert not result.unknown
    assert not result.bare_generics


def test_names_inside_metadata_are_checked_but_its_strings_are_data() -> None:
    tree = ast.parse(
        "from typing import Annotated, Literal\n"
        "def f(x: Annotated[int, tag('hello')]) -> Literal[Missing.value, 'blue']: ...\n"
    )
    messages = {message for _, message in hint_delta(ast.parse(""), tree).unknown}
    assert messages == {
        "`tag` is not defined in this file",
        "`Missing` is not defined in this file",
    }


def test_any_bindings_and_forward_references() -> None:
    tree = ast.parse(
        "import typing as t, typing_extensions\n"
        "from typing import Any as A, Literal, Annotated\n"
        "from other import Any\n"
        "_Value = A\n"
        "_Items = list[_Value]\n"
        "x: t.Any = 1\n"
        "def f(a: A, /, b: 'dict[str, A]', *args: _Value, c: typing_extensions.Any, "
        "**kw: _Items) -> tuple[t.Any, 'A']: ...\n"
        "def g(x: Any, y: Literal['A']) -> Annotated[int, 'A']: ...\n"
    )
    assert any_count(tree) == 7


@pytest.mark.parametrize("annotation", ["Any", "'Any'", "list['Any']", "Unknown"])
def test_unknown_names_are_rejected_before_tests(tmp_path: Path, annotation: str) -> None:
    base = _FUTURE + "from typing import Any as _Any\ndef echo(x): return x\n"
    repo, old, new = make_repo(tmp_path, base=base, head=base.replace("):", f") -> {annotation}:"))
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", tests="does-not-exist")
    assert code == 1, err
    assert cert is not None
    assert cert["verdict"] == "rejected"
    reason = cert["reasons"][0]
    assert reason["code"] == "unknown_name"
    assert reason["function"] == "echo"
    assert reason["line"] == 3
    assert "is not defined in this file" in reason["message"]
    if "Any" in annotation:
        assert "`Any` is not defined in this file; it is imported as `_Any`" in reason["message"]
    assert {"name": "runtime_evidence", "status": "skipped"} in cert["checks"]


def test_signature_delta_and_old_holes(tmp_path: Path) -> None:
    base = (
        _FUTURE + "from typing import Any as A, Literal\n_Value = A\n"
        "class C:\n    def f(self, x: A, y, z): return x\n"
        'def g(x: "OldHole"): pass\n'
    )
    head = base.replace("y, z):", 'y: list["_Value"], z: Literal["unbound"]) -> A:')
    repo, old, new = make_repo(tmp_path, base=base, head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    assert code == 0, (cert, err)
    assert cert is not None
    assert cert["any_count"] == 3
    assert cert["functions"][0]["any_places"] == ["x", "y", "return"]
    assert cert["functions"][1]["any_places"] == []
    assert cert["new_places"] == ["C.f.y", "C.f.z", "C.f.return"]
    assert cert["new_any_places"] == ["C.f.y", "C.f.return"]
