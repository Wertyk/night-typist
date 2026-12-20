"""The supervisor and an isolated Typist use the same Python matrix."""

import ast
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest
from conftest import make_repo

from witness.checks import export_tree, imports
from witness.cli import main
from witness.core import compare, strip_annotations

BASE = "def f(x): return x\n"
HEAD = "def f(x: int) -> int: return x\n"


@pytest.fixture
def linked(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Path, str, str]:
    real = tmp_path / "actual temporary directory"
    real.mkdir()
    link = tmp_path / "temporary link"
    link.symlink_to(real, target_is_directory=True)
    monkeypatch.setenv("TMPDIR", str(link))
    monkeypatch.setattr(tempfile, "tempdir", None)
    assert Path(tempfile.gettempdir()) == link
    repo, base, head = make_repo(real, file="demo.py", base=BASE, head=HEAD)
    alias = tmp_path / "linked checkout"
    alias.symlink_to(repo, target_is_directory=True)
    return alias, base, head


def test_linked_paths(linked: tuple[Path, str, str], capsys: pytest.CaptureFixture[str]) -> None:
    repo, base, head = linked
    args = ["--repo", str(repo), "--file", "demo.py", "--min-python", "3.14", "--base", base]
    assert main(["survey", "--repo", str(repo), "--files", "*.py"]) == 0
    assert json.loads(capsys.readouterr().out)["sha"] == head
    assert main(["certify", *args, "--head", head]) == 0
    assert json.loads(capsys.readouterr().out)["imported_versions"] == ["3.14"]
    assert main(["preview", *args]) == 0
    assert capsys.readouterr().out.startswith("CERTIFIED\n")


def test_compare_linked_paths(
    linked: tuple[Path, str, str], tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = linked
    stubs = tmp_path / "actual stubs"
    info = stubs / "demo-1.dist-info"
    info.mkdir(parents=True)
    (info / "METADATA").write_text("Name: demo\nVersion: 1\n")
    (stubs / "demo.pyi").write_text("def f(x: int) -> int: ...\n")
    alias = tmp_path / "linked stubs"
    alias.symlink_to(stubs, target_is_directory=True)
    args = [
        "compare",
        "--repo",
        str(repo),
        "--base",
        base,
        "--head",
        head,
        "--files",
        "demo.py",
        "--python-path",
        ".",
        "--stubs",
        str(alias),
    ]
    assert main(args) == 0
    report = json.loads(capsys.readouterr().out)
    assert [(row["place"], row["verdict"]) for row in report["places"]] == [
        ("x", "same"),
        ("return", "same"),
    ]


def test_compare_exports(linked: tuple[Path, str, str]) -> None:
    repo, base, head = linked
    with tempfile.TemporaryDirectory() as temp:
        left = export_tree(repo, base, Path(temp) / "old tree")
        right = export_tree(repo, head, Path(temp) / "new tree")
        assert left == left.resolve()
        assert right == right.resolve()
        trees = [strip_annotations(ast.parse((p / "demo.py").read_bytes())) for p in (left, right)]
        assert compare(*trees).same
        assert imports.compare_imports(left, right, "demo.py", (".",), 14, set()) == (["3.14"], [])


def test_empty_room_and_repeatable_options(tmp_path: Path) -> None:
    repo, base, head = make_repo(
        tmp_path, base=BASE, head="from __future__ import annotations\n" + HEAD
    )
    home = tmp_path / "empty home"
    home.mkdir()
    available = imports.interpreters()
    args = [
        "--file",
        "pkg/mod.py",
        "--base",
        base,
        "--min-python",
        "3.11",
        "--static-only",
        "3.12",
        "--static-only",
        "3.11",
    ]
    for version in ("3.13", "3.14"):
        link = tmp_path / f"python {version}"
        link.symlink_to(available[version])
        args.extend(["--interpreter", f"{version}={link}"])
    for command in (["preview"], ["certify", "--head", head]):
        proc = subprocess.run(
            [Path(sys.executable).with_name("witness"), *command, "--repo", repo, *args],
            env={"HOME": str(home), "PATH": "/usr/bin:/bin"},
            capture_output=True,
            text=True,
            check=False,
        )
        assert proc.returncode == 0, proc.stderr
        if command[0] == "preview":
            assert proc.stdout.startswith("CERTIFIED\n")
        else:
            evidence = json.loads(proc.stdout)
            assert evidence["imported_versions"] == ["3.13", "3.14"]
            assert evidence["static_only_versions"] == ["3.11", "3.12"]


@pytest.mark.parametrize("mapping", ["3.14=/missing", "3.13={python}", "3.14=relative", "bad"])
def test_bad_or_partial_inventory_is_a_tool_error(
    tmp_path: Path,
    mapping: str,
    capsys: pytest.CaptureFixture[str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(imports, "interpreters", lambda: pytest.fail("must not look up uv"))
    repo, base, _ = make_repo(
        tmp_path, base=BASE, head="from __future__ import annotations\n" + HEAD
    )
    args = [
        "preview",
        "--repo",
        str(repo),
        "--base",
        base,
        "--file",
        "pkg/mod.py",
        "--min-python",
        "3.13",
        "--interpreter",
        mapping.format(python=sys.executable),
    ]
    if mapping != "3.13={python}":
        args.extend(["--interpreter", f"3.13={sys.executable}"])
    assert main(args) == 2
    captured = capsys.readouterr()
    assert not captured.out
    assert "interpreter" in captured.err


def test_all_static_is_explicit_and_needs_no_lookup(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(imports, "interpreters", lambda: pytest.fail("must not look up uv"))
    repo, base, head = make_repo(tmp_path, base=BASE, head=HEAD)
    args = [
        "certify",
        "--repo",
        str(repo),
        "--base",
        base,
        "--head",
        head,
        "--file",
        "pkg/mod.py",
        "--min-python",
        "3.14",
    ]
    assert main([*args, "--static-only", "3.11"]) == 2
    assert "static-only" in capsys.readouterr().err
    assert main([*args, "--static-only", "3.14"]) == 0
    evidence = json.loads(capsys.readouterr().out)
    assert evidence["static_only_versions"] == ["3.14"]
    assert evidence["imported_versions"] == []


def test_wrong_binary_is_not_an_import_outcome(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, _ = make_repo(
        tmp_path, base=BASE, head="from __future__ import annotations\n" + HEAD
    )
    args = [
        "preview",
        "--repo",
        str(repo),
        "--base",
        base,
        "--file",
        "pkg/mod.py",
        "--min-python",
        "3.13",
        "--interpreter",
        f"3.13={sys.executable}",
        "--static-only",
        "3.14",
    ]
    assert main(args) == 2
    captured = capsys.readouterr()
    assert not captured.out
    assert "3.13" in captured.err


def test_static_only_still_checks_the_floor(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(tmp_path, base=BASE, head="from typing import Literal\n" + BASE)
    args = ["certify", "--repo", str(repo), "--base", base, "--head", head, "--file", "pkg/mod.py"]
    assert main([*args, "--static-only", "3.7"]) == 1
    assert json.loads(capsys.readouterr().out)["reasons"][0]["code"] == "unavailable_import"
