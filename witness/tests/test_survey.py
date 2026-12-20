"""Survey the checked-out commit without importing any repository modules."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest
from conftest import git, make_repo

from witness.cli import main


def test_doctor_checks_the_actual_witness_environment(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head="")
    args = ["survey", "--repo", str(repo), "--files", "pkg/*.py", "--forbid-stubs"]
    assert main([*args, "pytest"]) == 2
    captured = capsys.readouterr()
    assert not captured.out
    assert "stub package pytest is installed" in captured.err
    assert main([*args, "absent-stubs-for-test"]) == 0


def test_survey_reports_files_once_in_path_order_and_functions_in_source_order(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    source = (
        "raise RuntimeError('do not import')\n"
        "class Zoo:\n"
        "    @classmethod\n"
        "    async def z(cls, x: int, /, *args: str, **kw: int) -> int:\n"
        "        if x:\n"
        "            return 0\n"
        "        return 1\n"
        "    def a(self, *, y) -> None: pass\n"
        "def apple():\n"
        "    def inner(x): return x if x else 1\n"
        "    return inner\n"
        "if True:\n"
        "    def conditional() -> None: pass\n"
    )
    repo, _, sha = make_repo(
        tmp_path,
        base="",
        head=source,
        head_files={"pkg/a.py": "exec('x = 1')\n", "pkg/other/b.py": "def broken(:\n"},
    )
    code = main(["survey", "--repo", str(repo), "--files", "pkg/*.py", "--files", "pkg/**/[ab].py"])
    assert code == 0
    data = json.loads(capsys.readouterr().out)
    assert data["schema_version"] == 1
    assert data["sha"] == sha
    assert [f["path"] for f in data["files"]] == ["pkg/a.py", "pkg/mod.py", "pkg/other/b.py"]
    first, mod, broken = data["files"]
    assert first["reads_annotations"] is True
    assert first["functions"] == []
    assert mod == {
        "path": "pkg/mod.py",
        "content_hash": hashlib.sha256(source.encode()).hexdigest(),
        "reads_annotations": False,
        "functions": [
            {"qualname": "Zoo.z", "line": 4, "annotated": True, "complexity": 2},
            {"qualname": "Zoo.a", "line": 8, "annotated": False, "complexity": 1},
            {"qualname": "apple", "line": 9, "annotated": False, "complexity": 1},
            {"qualname": "conditional", "line": 13, "annotated": True, "complexity": 1},
        ],
    }
    assert broken["error"]
    assert "functions" not in broken
    assert git(repo, "status", "--porcelain") == ""


def test_preflight_survey_requires_a_complete_matrix(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    from witness.checks import imports

    repo, _, _ = make_repo(tmp_path, base="", head="raise AssertionError()")
    monkeypatch.setattr(imports, "interpreters", lambda: {"3.14": "/bin/python"})
    args = ["survey", "--repo", str(repo), "--files", "pkg/*.py", "--min-python", "3.13"]
    assert main(args) == 2
    captured = capsys.readouterr()
    assert not captured.out
    assert "3.13" in captured.err
    assert main([*args, "--static-only", "3.13"]) == 0
    assert json.loads(capsys.readouterr().out)["interpreters"] == {"3.14": "/bin/python"}


def test_survey_limits_inventory_to_source_roots_without_importing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, _, _ = make_repo(
        tmp_path,
        file="src/pkg/mod.py",
        base="",
        head="raise RuntimeError('do not import')\n",
        head_files={"lib/helper.py": "def helper(): pass\n"},
    )
    args = ["survey", "--repo", str(repo), "--files", "**/*.py", "--python-path", "src"]
    assert main([*args, "--python-path", "lib"]) == 0
    files = json.loads(capsys.readouterr().out)["files"]
    assert [f["path"] for f in files] == ["lib/helper.py", "src/pkg/mod.py"]
    assert main([*args, "--python-path", ".."]) == 2
    assert "--python-path" in capsys.readouterr().err


def test_survey_validates_explicit_test_locations_without_running_them(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, _, _ = make_repo(
        tmp_path,
        base="",
        head="x = 1\n",
        head_files={"pkg/tests/test_pkg.py": "raise RuntimeError('do not run')\n"},
    )
    args = ["survey", "--repo", str(repo), "--files", "pkg/*.py", "--tests", "tests"]
    assert main([*args, "--tests", "pkg/tests"]) == 0
    assert json.loads(capsys.readouterr().out)["files"][0]["path"] == "pkg/mod.py"
    assert main([*args, "--tests", "../outside"]) == 2
    assert "--tests" in capsys.readouterr().err


def test_survey_detects_all_reader_categories_without_a_diff(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    cases = [
        "print(f.__annotations__)",
        "eval('1')",
        "compile('x', '', 'exec')",
        "@dataclass(frozen=True)\nclass C: pass",
        "class D(NamedTuple): pass",
        "class P(typing.Protocol[T]): pass",
        "class T(typing.TypedDict): pass",
        "@functools.singledispatch\ndef f(x): pass",
        "@f.register\ndef g(x): pass",
    ]
    repo, _, _ = make_repo(
        tmp_path, base="", head="", head_files={f"pkg/{i}.py": text for i, text in enumerate(cases)}
    )
    assert main(["survey", "--repo", str(repo), "--files", "pkg/[0-9].py"]) == 0
    files = json.loads(capsys.readouterr().out)["files"]
    assert [f["reads_annotations"] for f in files] == [True] * len(cases)


@pytest.mark.parametrize("pattern", ["missing*.py", "../*.py", "pkg/link.py", "absolute"])
def test_survey_rejects_empty_or_outside_matches(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], pattern: str
) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head="x = 1\n")
    outside = tmp_path / "other.py"
    outside.write_text("x = 1\n")
    (repo / "pkg/link.py").symlink_to(outside)
    git(repo, "add", "pkg/link.py")
    git(repo, "commit", "-qm", "link")
    if pattern == "absolute":
        pattern = str(outside)
    assert main(["survey", "--repo", str(repo), "--files", pattern]) == 2
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err
