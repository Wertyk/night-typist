"""The same repo-relative source roots and test selections apply to every evidence run."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from conftest import git, make_repo

from witness.cli import main

_FILE = "src/cachepkg/keys.py"
_BASE = "from helper import value\ndef key(x): return value(x)\n"
_HINT = "from __future__ import annotations\n" + _BASE.replace("key(x)", "key(x: int) -> int")
_OPTIONS = [
    "--min-python",
    "3.11",
    "--python-path",
    "lib",
    "--python-path",
    "src",
    "--tests",
    "src/cachepkg/tests",
    "--tests",
    "integration",
]
_FILES = {
    "pytest.ini": "[pytest]\nfilterwarnings = error\n",
    "src/cachepkg/__init__.py": "",
    "lib/helper.py": "def value(x): return x\n",
    "src/cachepkg/tests/test_version.py": (
        "from importlib.metadata import version\nfrom cachepkg.keys import key\n"
        "def test_version(): version('not-an-installed-distribution')\n"
        "def test_key(): assert key(1) == 1\n"
    ),
    "integration/test_other.py": "from cachepkg.keys import key\ndef test_other(): key(2)\n",
    "tests/test_unselected.py": "raise RuntimeError('not selected')\n",
}


def test_certify_src_package_with_multiple_suites_and_old_failure(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(tmp_path, file=_FILE, base=_BASE, head=_HINT, base_files=_FILES)
    code = main(
        [
            "certify",
            "--repo",
            str(repo),
            "--base",
            base,
            "--head",
            head,
            "--file",
            _FILE,
            *_OPTIONS,
        ]
    )
    result = capsys.readouterr()
    assert code == 0, result
    certificate = json.loads(result.out)
    assert certificate["functions"][0]["witnessed"] is True
    assert certificate["file"] == _FILE
    assert git(repo, "status", "--porcelain") == ""


@pytest.mark.parametrize(
    "suite", ["src/cachepkg/tests/test_version.py", "integration/test_other.py"]
)
def test_preview_instruments_the_imported_module_in_each_suite(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], suite: str
) -> None:
    files = {**_FILES, suite: "from cachepkg.keys import key\ndef test_wrong(): key('bad')\n"}
    repo, _, _ = make_repo(tmp_path, file=_FILE, base=_BASE, head=_BASE, base_files=files)
    (repo / _FILE).write_text(_HINT)
    code = main(["preview", "--repo", str(repo), "--file", _FILE, *_OPTIONS])
    result = capsys.readouterr()
    assert code == 1, result
    assert result.out.startswith("REJECTED\n")
    assert "test_wrong" in result.out
    assert "parameter x" in result.out
    assert "3" in result.out.splitlines()[1]


def test_mypy_resolves_namespace_and_second_root_but_checks_source_not_stub(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    base = "from .other import get_value\ndef key(): return get_value()\n"
    files = {
        "src/cachepkg/other.py": "from helper import get_value\n",
        "lib/helper.py": "def get_value() -> int: return 42\n",
        "src/cachepkg/keys.pyi": "def key() -> int: ...\n",
        "src/cachepkg/__init__.py": "",
    }
    repo, _, _ = make_repo(tmp_path, file=_FILE, base=base, head=base, base_files=files)
    (repo / _FILE).write_text(base.replace("key():", "key() -> str:"))
    code = main(
        [
            "preview",
            "--repo",
            str(repo),
            "--file",
            _FILE,
            "--min-python",
            "3.14",
            "--python-path",
            "src",
            "--python-path",
            "lib",
        ]
    )
    result = capsys.readouterr()
    assert code == 1, result
    assert "[return-value]" in result.out
    assert "key" in result.out


def test_package_initializer_has_the_package_module_name(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    file = "src/cachepkg/__init__.py"
    repo, _, _ = make_repo(
        tmp_path,
        file=file,
        base="",
        head="def key(x): return x\n",
        base_files={"tests/test_key.py": "from cachepkg import key\ndef test_key(): key('bad')\n"},
    )
    (repo / file).write_text("from __future__ import annotations\ndef key(x: int): return x\n")
    code = main(
        [
            "preview",
            "--repo",
            str(repo),
            "--file",
            file,
            "--python-path",
            "src",
            "--min-python",
            "3.11",
        ]
    )
    result = capsys.readouterr()
    assert code == 1, result
    assert "parameter x" in result.out


@pytest.mark.parametrize("path", ["missing", "lib/helper.py", "link", "lib"])
def test_invalid_or_noncontaining_source_root_is_a_tool_error(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], path: str
) -> None:
    repo, _, _ = make_repo(tmp_path, file=_FILE, base=_BASE, head=_BASE, base_files=_FILES)
    (repo / "link").symlink_to(tmp_path, target_is_directory=True)
    git(repo, "add", "link")
    git(repo, "commit", "-qm", "link")
    (repo / _FILE).write_text(_HINT)
    code = main(["preview", "--repo", str(repo), "--file", _FILE, "--python-path", path])
    result = capsys.readouterr()
    assert code == 2, result
    assert not result.out
    assert "--python-path" in result.err
