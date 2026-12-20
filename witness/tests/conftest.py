"""Shared helpers for Witness tests: build tiny git repositories and drive the CLI."""

from __future__ import annotations

import contextlib
import io
import json
import subprocess
from pathlib import Path
from typing import Any

from witness.cli import main


def git(repo: Path, *args: str) -> str:
    """Run a git command in ``repo`` and return stdout."""

    proc = subprocess.run(
        ["git", "-C", str(repo), *args],
        capture_output=True,
        text=True,
        check=True,
    )
    return proc.stdout


def make_repo(
    tmp_path: Path,
    *,
    file: str = "pkg/mod.py",
    base: str,
    head: str,
    base_files: dict[str, str] | None = None,
    head_files: dict[str, str] | None = None,
) -> tuple[Path, str, str]:
    """Create a repo whose ``base`` commit has ``base`` at ``file`` and whose ``head``
    commit has ``head``. Extra files can be added to either commit via the ``*_files``
    mappings of path -> content."""

    repo = tmp_path / "repo"
    repo.mkdir()
    git(repo, "init", "-q", "-b", "main")
    git(repo, "config", "user.email", "test@example.com")
    git(repo, "config", "user.name", "Test")

    target = repo / file
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(base, encoding="utf-8")
    base_files = dict(base_files or {})
    base_files.setdefault("tests/test_trivial.py", "def test_trivial():\n    assert True\n")
    head_files = dict(head_files or {})
    head_files.setdefault("tests/test_trivial.py", "def test_trivial():\n    assert True\n")
    for path, content in base_files.items():
        p = repo / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "base")
    base_sha = git(repo, "rev-parse", "HEAD").strip()

    target.write_text(head, encoding="utf-8")
    for path, content in head_files.items():
        p = repo / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "--allow-empty", "-m", "head")
    head_sha = git(repo, "rev-parse", "HEAD").strip()

    return repo, base_sha, head_sha


def run_certify(
    repo: Path,
    base: str,
    head: str,
    file: str,
    *,
    min_python: str | None = "3.11",
    tests: str | None = None,
) -> tuple[int, dict[str, Any] | None, str]:
    """Run ``witness certify`` in-process; return exit code, certificate and stderr."""

    argv = ["certify", "--repo", str(repo), "--base", base, "--head", head, "--file", file]
    if min_python is not None:
        argv += ["--min-python", min_python]
    if tests is not None:
        argv += ["--tests", tests]

    out = io.StringIO()
    err = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = main(argv)

    data: dict[str, Any] | None = None
    if out.getvalue().strip():
        data = json.loads(out.getvalue())
    return code, data, err.getvalue()
