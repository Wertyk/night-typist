"""Tests for the git and process check helpers."""

from __future__ import annotations

import shutil
from pathlib import Path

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
from witness.checks.process import run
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


def test_run_raises_on_missing_tool() -> None:
    with pytest.raises(ToolNotFoundError):
        run(["definitely-not-a-real-tool-xyz"])


def test_run_raises_on_timeout() -> None:
    with pytest.raises(ToolTimeoutError):
        run(["sleep", "5"], timeout=0.2)
