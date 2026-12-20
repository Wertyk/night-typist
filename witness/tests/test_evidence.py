"""Actionable diagnostics and the boundary between a rejection and a tool failure."""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest
from conftest import git, make_repo, run_certify

from witness.checks import MypyError, mypy_check, run_recorder
from witness.errors import WitnessError

_FUTURE = "from __future__ import annotations\n"


@pytest.mark.parametrize("condition", ["'pytest' in sys.modules", "'pytest' not in sys.modules"])
@pytest.mark.parametrize("base_broken", [False, True])
def test_module_import_failure(tmp_path: Path, condition: str, base_broken: bool) -> None:
    source = (
        "import sys\n"
        f"if {condition} and ('annotations' in globals() or {base_broken}):\n"
        "    raise ValueError('bad annotations')\n"
    )
    repo, old, new = make_repo(tmp_path, base=source, head=_FUTURE + source)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    if base_broken:
        assert code == 2, (cert, err)
        assert cert is None
        assert "ValueError: bad annotations" in err
    else:
        assert code == 1, (cert, err)
        assert cert is not None
        assert cert["verdict"] == "rejected"
        reason = next(r for r in cert["reasons"] if r["code"] == "import_failed")
        assert "ValueError: bad annotations" in reason["message"]
        assert "Traceback" not in reason["message"]
    assert git(repo, "status", "--porcelain") == ""


@pytest.mark.parametrize(
    ("addition", "message"),
    [
        ("from typing import MissingName\n", "ImportError: cannot import name 'MissingName'"),
        (
            'from typing import TypeVar\n_T = TypeVar("_T", bound=Stats)\n',
            "NameError: name 'Stats' is not defined",
        ),
    ],
)
def test_plain_import_failure_reports_the_original_exception(
    tmp_path: Path, addition: str, message: str
) -> None:
    body = "class Stats: pass\n"
    repo, old, new = make_repo(tmp_path, base=body, head=_FUTURE + addition + body)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    assert code == 1, (cert, err)
    assert cert is not None
    assert cert["reasons"][0]["code"] == "import_failed"
    assert message in cert["reasons"][0]["message"]


def test_unrelated_collection_crash_is_not_a_verdict(tmp_path: Path) -> None:
    repo, old, new = make_repo(
        tmp_path,
        base="",
        head=_FUTURE,
        base_files={"tests/test_broken.py": "raise RuntimeError('not the target')\n"},
    )
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    assert code == 2, (cert, err)
    assert cert is None


@pytest.mark.parametrize("arg", ["file", "tests"])
def test_recorder_refuses_checkout_escape(tmp_path: Path, arg: str) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head=_FUTURE)
    outside = tmp_path / "other.py"
    outside.write_text("x = 1\n")
    (repo / "link.py").symlink_to(outside)
    with pytest.raises(WitnessError, match="outside"):
        run_recorder(
            repo,
            "link.py" if arg == "file" else "pkg/mod.py",
            "link.py" if arg == "tests" else "tests",
        )


def test_plain_tests_do_not_follow_symlink_outside_checkout(tmp_path: Path) -> None:
    repo, old, _ = make_repo(tmp_path, base="", head="")
    outside = tmp_path / "test_other.py"
    outside.write_text("def test_outside(): pass\n")
    (repo / "tests/link.py").symlink_to(outside)
    git(repo, "add", "tests/link.py")
    git(repo, "commit", "-qm", "link")
    old = git(repo, "rev-parse", "HEAD").strip()
    (repo / "pkg/mod.py").write_text(_FUTURE)
    git(repo, "commit", "-qam", "future")
    new = git(repo, "rev-parse", "HEAD").strip()
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", tests="tests/link.py")
    assert code == 2, (cert, err)
    assert cert is None
    assert "outside" in err


@pytest.mark.parametrize(
    ("body", "hint", "exercise", "expected"),
    [
        ("def f(): yield 42", "Generator[str, None, None]", "next(f())", "yielded an int"),
        (
            "def f():\n    x = yield 1\n    yield 2",
            "Generator[int, str, None]",
            "g = f(); next(g); g.send(42)",
            "was sent an int",
        ),
        ("async def f(): return 42", "str", "asyncio.run(f())", "returned an int"),
        ("def f(): return 42", "str", "f()", "returned an int"),
        ("def f(): return None", "str", "f()", "returned None"),
        ("def f(): return 42", "str | bytes", "f()", "returned an int"),
        ("def f(): yield [42]", "Generator[list[str], None, None]", "next(f())", "yielded a list"),
    ],
)
def test_contradiction_describes_direction_type_hint_and_test(
    tmp_path: Path, body: str, hint: str, exercise: str, expected: str
) -> None:
    tests = f"import asyncio\nfrom pkg.mod import f\n\ndef test_it():\n    {exercise}\n"
    head = _FUTURE + "from typing import Generator\n" + body.replace("f():", f"f() -> {hint}:")
    repo, old, new = make_repo(
        tmp_path,
        base=body,
        head=head,
        base_files={"tests/test_mod.py": tests, "pkg/__init__.py": ""},
    )
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    assert code == 1, (cert, err)
    assert cert is not None
    reason = next(r for r in cert["reasons"] if r["code"] == "hint_contradicted")
    assert reason["function"] == "f"
    assert f"f {expected}" in reason["message"]
    expected_hint = hint if "Generator" not in hint else ("list[str]" if "list" in hint else "str")
    assert f"hint says {expected_hint}" in reason["message"]
    assert "tests/test_mod.py::test_it" in reason["message"]


@pytest.mark.parametrize(
    ("head", "reason", "action"),
    [
        ("x = 1  # changed\n", "comment_changed", "restore"),
        ("x = 1\ny: int\n", "bare_annotation", "remove"),
        ("x: = 1\n", "syntax_error", "fix"),
        ("from typing import *\nx = 1\n", "logic_changed", "explicit"),
    ],
)
def test_static_rejection_messages_give_a_next_step(
    tmp_path: Path, head: str, reason: str, action: str
) -> None:
    repo, old, new = make_repo(tmp_path, base="x = 1\n", head=_FUTURE + head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    assert code == 1, (cert, err)
    assert cert is not None
    assert cert["reasons"][0]["code"] == reason
    assert action in cert["reasons"][0]["message"].lower()


def test_mypy_refuses_symlink_escape_before_launch(tmp_path: Path) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head="")
    (tmp_path / "other.py").touch()
    (repo / "-link.py").symlink_to(tmp_path / "other.py")
    with pytest.raises(WitnessError, match="outside"):
        mypy_check.run_mypy(repo, "-link.py", tmp_path)


def test_mypy_failure_without_diagnostics_is_not_a_pass(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg/mod.py").touch()
    failure = subprocess.CompletedProcess(["mypy"], 2, stdout="", stderr="mypy could not start")
    monkeypatch.setattr(mypy_check, "run", lambda *args, **kwargs: failure)
    with pytest.raises(WitnessError, match="mypy could not start"):
        mypy_check.run_mypy(tmp_path, "pkg/mod.py", tmp_path)


def test_mypy_error_names_innermost_function_and_line(tmp_path: Path) -> None:
    body = (
        "class C:\n"
        "    def outer(self):\n"
        "        if True:\n"
        "            def inner(x):\n"
        "                return x\n"
        "            return inner\n"
    )
    head = _FUTURE + body.replace("inner(x):", "inner(x: int) -> str:")
    repo, old, new = make_repo(tmp_path, base=body, head=head)
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py")
    assert code == 1, (cert, err)
    assert cert is not None
    reason = next(r for r in cert["reasons"] if r["code"] == "mypy_error")
    assert reason["line"] == 6
    assert reason["function"] == "C.outer.<locals>.inner"
    for part in ("[return-value]", "C.outer.<locals>.inner", "hint", "code"):
        assert part in reason["message"]


@pytest.mark.parametrize(
    ("error_code", "parts"),
    [
        ("arg-type", ["widen", "C.f", "code"]),
        ("assignment", ["correct", "C.f", "code"]),
        ("var-annotated", ["_pq: List[Any] = []", "value"]),
        ("name-defined", ["typing", "collections.abc", "TYPE_CHECKING"]),
        ("other", ["leave out", "hint"]),
    ],
)
def test_mypy_guidance_by_error_code(error_code: str, parts: list[str]) -> None:
    error = MypyError(message=f"original text  [{error_code}]", line=1)
    message = error.guidance("C.f")
    assert error.message in message
    for part in parts:
        assert part in message
