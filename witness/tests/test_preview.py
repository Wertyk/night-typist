"""Preview the working tree, never the index or a certificate for an uncommitted file."""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from conftest import git, make_repo

from witness.cli import main

_FILE = "pkg/mod.py"
_BASE = "def echo(x):\n    return x\n"
_HINT = "from __future__ import annotations\ndef echo(x: int) -> int:\n    return x\n"


def _preview(repo: Path, capsys: pytest.CaptureFixture[str], code: int, *args: str) -> list[str]:
    actual = main(["preview", "--repo", str(repo), "--file", _FILE, "--min-python", "3.11", *args])
    captured = capsys.readouterr()
    assert actual == code, captured
    assert not captured.err
    lines = captured.out.splitlines()
    assert "preview" in lines[-1].lower()
    assert "commit" in lines[-1].lower()
    assert "again" in lines[-1].lower()
    assert "schema_version" not in captured.out
    return lines[:-1]


def _snapshot(repo: Path) -> dict[Path, bytes]:
    # Includes the index, refs, reflogs and object store, not just git status.
    return {p.relative_to(repo): p.read_bytes() for p in repo.rglob("*") if p.is_file()}


def test_preview_uses_working_bytes_and_runs_tests_in_a_temporary_commit(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    test = (
        "import subprocess\nfrom pathlib import Path\nfrom pkg.mod import echo\n"
        "def test_echo():\n"
        "    assert echo(1) == 1\n"
        "    data = subprocess.check_output(['git', 'show', 'HEAD:pkg/mod.py'])\n"
        "    assert data == Path('pkg/mod.py').read_bytes()\n"
        "    Path('created-by-tests').touch()\n"
    )
    repo, _, _ = make_repo(
        tmp_path,
        base=_BASE,
        head=_BASE,
        base_files={"tests/test_echo.py": test, ".gitignore": "scratch\n"},
    )
    (repo / "scratch").write_text("ignored")
    target = repo / _FILE
    target.write_text("invalid stage!")
    git(repo, "add", _FILE)
    target.write_text(_HINT)
    before = _snapshot(repo)
    assert _preview(repo, capsys, 0) == ["CERTIFIED"]
    assert _snapshot(repo) == before


def test_preview_no_change_and_nondefault_base(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, _, _ = make_repo(tmp_path, base=_BASE, head=_HINT)
    assert _preview(repo, capsys, 1) == ["NOTHING CHANGED"]
    assert _preview(repo, capsys, 0, "--base", "HEAD~1") == ["CERTIFIED"]


def test_preview_reports_each_reason_with_location(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, _, _ = make_repo(tmp_path, base=_BASE, head=_BASE)
    (repo / _FILE).write_text("def echo(x: int):\n    return 0\n")
    verdict, logic, future = _preview(repo, capsys, 1)
    assert verdict == "REJECTED"
    for reason in (logic, future):
        assert "echo" in reason
        assert "1" in reason
    assert "Restore" in logic
    assert "__future__" in future


def test_preview_advises_only_on_new_weak_places(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    base = (
        "from __future__ import annotations\nimport typing as t\n"
        "def echo(old: t.Any, x, y, z, w): return x\n"
    )
    repo, _, _ = make_repo(tmp_path, base=base, head=base)
    (repo / _FILE).write_text(
        base.replace("x, y, z, w):", "x: list[t.Any], y: dict, z: t.Callable, w: list) -> object:")
    )
    verdict, *advice = _preview(repo, capsys, 0)
    assert verdict == "CERTIFIED"
    text = "\n".join(advice)
    assert "echo.old" not in text
    for part in (
        "echo.x",
        "echo.y",
        "echo.z",
        "echo.w",
        "echo.return",
        "Hashable",
        "TypeVar",
        "ANY",
        "Mapping",
        "Iterable",
        "Callable",
        "object",
    ):
        assert part in text


def test_preview_needs_human(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    reader = "print(echo.__annotations__)\n"
    repo, _, _ = make_repo(tmp_path, base=_BASE, head=_BASE + reader)
    (repo / _FILE).write_text(_HINT + reader)
    verdict, reason = _preview(repo, capsys, 3)
    assert verdict == "NEEDS HUMAN"
    assert "human" in reason.lower()
    assert "4" in reason


@pytest.mark.parametrize("change", ["staged", "untracked", "deleted", "renamed", "mode"])
def test_preview_rejects_the_whole_diff_outside_scope(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], change: str
) -> None:
    repo, _, _ = make_repo(tmp_path, base=_BASE, head=_BASE)
    target = repo / _FILE
    target.write_text(_HINT)
    if change == "staged":
        git(repo, "add", _FILE)
        git(repo, "rm", "tests/test_trivial.py")
    elif change == "untracked":
        (repo / "other.py").write_text("x = 1\n")
    elif change == "deleted":
        target.unlink()
    elif change == "renamed":
        target.rename(repo / "other.py")
    else:
        target.chmod(0o755)
    before = _snapshot(repo)
    lines = _preview(repo, capsys, 1)
    assert lines[0] == "REJECTED"
    assert _FILE in lines[1]
    assert _snapshot(repo) == before


def test_preview_bad_base_is_a_tool_error(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, _, _ = make_repo(tmp_path, base=_BASE, head=_BASE)
    assert main(["preview", "--repo", str(repo), "--file", _FILE, "--base", "missing"]) == 2
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err


@pytest.mark.parametrize("command", ["preview", "certify"])
def test_absolute_entrypoint_without_a_venv_on_path(tmp_path: Path, command: str) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base=_BASE,
        head=_HINT if command == "certify" else _BASE,
        base_files={"tests/test_echo.py": "from pkg.mod import echo\ndef test_it(): echo('bad')\n"},
    )
    args = [
        command,
        "--file",
        _FILE,
        "--min-python",
        "3.14",
        "--interpreter",
        f"3.14={sys.executable}",
    ]
    if command == "certify":
        args.extend(["--repo", str(repo), "--base", base, "--head", head])
    else:
        (repo / _FILE).write_text(_HINT)
    home, tools, temp = (tmp_path / name for name in ("home", "bin", "temp"))
    for directory in (home, tools, temp):
        directory.mkdir()
    git_executable = shutil.which("git")
    assert git_executable is not None
    (tools / "git").symlink_to(git_executable)
    entrypoint = Path(sys.executable).with_name("witness")
    proc = subprocess.run(
        [entrypoint, *args],
        cwd=repo,
        capture_output=True,
        text=True,
        check=False,
        env={"HOME": str(home), "TMPDIR": str(temp), "PATH": str(tools)},
    )
    assert proc.returncode == 1, (proc.stdout, proc.stderr)
    assert "test_it" in proc.stdout
    assert "parameter x" in proc.stdout
    if command == "preview":
        verdict, reason, footer = proc.stdout.splitlines()
        assert verdict == "REJECTED"
        assert "echo" in reason
        assert "2" in reason
        assert "preview" in footer.lower()
    assert not list(temp.iterdir())
    assert not list(home.iterdir())
    assert not list(repo.rglob("__pycache__"))
