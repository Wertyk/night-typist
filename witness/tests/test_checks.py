"""Tests for the git and process check helpers."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from conftest import git, make_repo

from witness.checks import (
    diff_changes,
    ensure_clean,
    export_tree,
    file_at,
    head_sha,
    make_temp_dir,
    mode_changes,
)
from witness.checks.git import resolve_commit
from witness.checks.process import run
from witness.cli import main
from witness.errors import ToolNotFoundError, ToolTimeoutError, WitnessError


def test_head_sha_returns_current_commit(tmp_path: Path) -> None:
    repo, _, head = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f() -> int:\n    return 1\n"
    )
    assert head_sha(repo) == head


def test_ensure_clean_passes_on_clean_repo(tmp_path: Path) -> None:
    repo, _, _ = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f():\n    return 1\n"
    )
    ensure_clean(repo)


def test_ensure_clean_fails_on_dirty_repo(tmp_path: Path) -> None:
    repo, _, _ = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f():\n    return 1\n"
    )
    (repo / "pkg/mod.py").write_text("x = 1\n", encoding="utf-8")
    with pytest.raises(WitnessError):
        ensure_clean(repo)


def test_diff_changes_lists_modified_file(tmp_path: Path) -> None:
    repo, base_sha, head_sha = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f() -> int:\n    return 1\n"
    )
    entries = diff_changes(repo, base_sha, head_sha)
    assert [e.path for e in entries] == ["pkg/mod.py"]
    assert entries[0].status == "M"


def test_diff_changes_detects_rename(tmp_path: Path) -> None:
    repo, _base_sha, head_sha = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f():\n    return 1\n"
    )
    git(repo, "mv", "pkg/mod.py", "pkg/renamed.py")
    git(repo, "commit", "-q", "-m", "rename")
    new_head = git(repo, "rev-parse", "HEAD").strip()
    entries = diff_changes(repo, head_sha, new_head)
    assert entries[0].old_path == "pkg/mod.py"
    assert entries[0].path == "pkg/renamed.py"


def test_mode_changes_reports_path(tmp_path: Path) -> None:
    repo, _base_sha, head_sha = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f() -> int:\n    return 1\n"
    )
    (repo / "pkg/mod.py").chmod(0o755)
    git(repo, "add", "pkg/mod.py")
    git(repo, "commit", "-q", "-m", "mode")
    new_head = git(repo, "rev-parse", "HEAD").strip()
    assert mode_changes(repo, head_sha, new_head) == ["pkg/mod.py"]


def test_file_at_reads_historic_content(tmp_path: Path) -> None:
    repo, base_sha, _ = make_repo(
        tmp_path, base="def f():\n    return 1\n", head="def f():\n    return 2\n"
    )
    assert file_at(repo, base_sha, "pkg/mod.py") == b"def f():\n    return 1\n"


def test_export_tree_writes_whole_tree(tmp_path: Path, request: pytest.FixtureRequest) -> None:
    repo, base_sha, _ = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head="def f():\n    return 2\n",
        base_files={"pkg/__init__.py": ""},
    )
    dest = make_temp_dir("witness-test-")
    request.addfinalizer(lambda: shutil.rmtree(dest))
    assert export_tree(repo, base_sha, dest) == dest.resolve()
    assert (dest / "pkg/mod.py").read_text(encoding="utf-8") == "def f():\n    return 1\n"
    assert (dest / "pkg/__init__.py").exists()


def test_revision_and_blob_names_are_data_not_git_arguments(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    file = "--help.py"
    repo, base, head = make_repo(
        tmp_path, file=file, base="def f(): ...", head="def f() -> int: ..."
    )
    git(repo, "tag", "-a", "reviewed", "-m", "reviewed")
    git(repo, "update-ref", "refs/tags/--help", git(repo, "rev-parse", "reviewed").strip())
    calls: list[list[str]] = []
    original = subprocess.run

    def trace(argv: list[str], **kwargs: Any) -> Any:
        calls.append(argv)
        assert kwargs["cwd"] == str(repo) or kwargs["cwd"] == repo
        return original(argv, **kwargs)

    monkeypatch.setattr(subprocess, "run", trace)
    assert main(["hints", "--repo", str(repo), "--head=--help", f"--file={file}"]) == 0
    assert json.loads(capsys.readouterr().out)["new_places"] == ["f.return"]
    assert resolve_commit(repo, ":/^base") == base
    assert head_sha(repo) == head
    ensure_clean(repo)
    assert diff_changes(repo, base, head)[0].path == file
    assert mode_changes(repo, base, head) == []
    assert export_tree(repo, head, tmp_path / "snapshot").joinpath(file).is_file()
    assert calls
    for argv in calls:
        assert "-C" not in argv
        assert not any("--help" in arg or ":/^base" in arg for arg in argv)


@pytest.mark.parametrize(
    "revision",
    ["", "--version", "HEAD\nHEAD", "HEAD\r", "HEAD\0HEAD", "HEAD^{tree}", "HEAD:pkg/mod.py"],
)
def test_only_one_commit_per_request(tmp_path: Path, revision: str) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head="")
    with pytest.raises(WitnessError, match="expected a commit"):
        resolve_commit(repo, revision)


def test_argv_boundaries_for_dash_prefixed_checkout_paths(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    file = "-src/demo.py"
    repo, base, head = make_repo(
        tmp_path,
        file=file,
        base="def f(x): return x\n",
        head="from __future__ import annotations\ndef f(x: int) -> int: return x\n",
        base_files={"-tests/test_demo.py": "from demo import f\ndef test_f(): assert f(3) == 3\n"},
    )
    git(repo, "update-ref", "refs/tags/-before", base)
    original = subprocess.run
    calls: list[list[str]] = []

    def trace(argv: list[str], **kwargs: Any) -> Any:
        calls.append(list(map(str, argv)))
        return original(argv, **kwargs)

    monkeypatch.setattr(subprocess, "run", trace)
    code = main(
        [
            "certify",
            "--repo",
            str(repo),
            "--base=-before",
            "--head",
            head,
            f"--file={file}",
            "--tests=-tests",
            "--python-path=-src",
            "--min-python",
            "3.14",
            "--interpreter",
            f"3.14={sys.executable}",
        ]
    )
    result = capsys.readouterr()
    assert code == 0, result
    cert = json.loads(result.out)
    assert (cert["base_sha"], cert["file"]) == (base, file)
    assert cert["functions"][0]["witnessed"]
    for argv in calls:
        assert "-C" not in argv and "-before" not in argv
        for i, arg in enumerate(argv):
            if "-src" in arg or "-tests" in arg:
                assert Path(arg).is_absolute() and "--" in argv[:i]


def test_adapter_absolute_selections_are_rebased_in_preview(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, _ = make_repo(
        tmp_path,
        file="-src/f.py",
        base="def f(): pass\n",
        head="from __future__ import annotations\ndef f() -> None: pass\n",
    )
    git(repo, "update-ref", "refs/tags/-old", base)
    code = main(
        [
            "preview",
            "--repo",
            str(repo),
            "--base=-old",
            "--file",
            str(repo / "-src/f.py"),
            "--python-path",
            str(repo / "-src"),
            "--tests",
            str(repo / "tests"),
            "--min-python",
            "3.14",
            "--interpreter",
            f"3.14={sys.executable}",
        ]
    )
    result = capsys.readouterr()
    assert code == 0, result
    assert result.out.startswith("CERTIFIED")


def test_invalid_blob_and_revision_operands_fail_closed(tmp_path: Path) -> None:
    repo, _, head = make_repo(tmp_path, base="", head="")
    for name in ("pkg", "absent", "pkg/mod.py\0HEAD"):
        with pytest.raises(WitnessError):
            file_at(repo, head, name)
    for operation in (mode_changes, diff_changes):
        with pytest.raises(WitnessError, match="object id"):
            operation(repo, "--stat", head)
    with pytest.raises(WitnessError, match="object id"):
        export_tree(repo, "--help", tmp_path / "snapshot")


def test_run_raises_on_missing_tool() -> None:
    with pytest.raises(ToolNotFoundError):
        run(["definitely-not-a-real-tool-xyz"])


def test_run_raises_on_timeout() -> None:
    with pytest.raises(ToolTimeoutError):
        run(["sleep", "5"], timeout=0.2)
