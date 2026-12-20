"""Import matrix, raw source and behavioral evidence, including negative controls."""

from __future__ import annotations

import hashlib
import inspect
import itertools
import json
import statistics
import subprocess
from pathlib import Path

import pytest
from conftest import git, make_repo, run_certify

from witness.checks import file_at
from witness.cli import main

FUTURE = "from __future__ import annotations\n"


def test_missing_version_cannot_certify(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from witness.checks import imports

    versions = imports.interpreters()
    monkeypatch.setattr(imports, "interpreters", lambda: {"3.14": versions["3.14"]})
    repo, old, new = make_repo(tmp_path, base="x = 1", head=FUTURE + "x: int = 1")
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python=None)
    assert code == 2, (cert, err)
    assert cert is None
    assert "interpreter" in err
    assert "3.7" in err


def test_no_uv_no_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    from witness.checks.imports import interpreters

    monkeypatch.setenv("PATH", "")
    assert interpreters() == {}


def test_uv_paths_relative_to_the_working_directory(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from witness.checks.imports import interpreters

    monkeypatch.chdir(tmp_path)
    binary = tmp_path / "managed python"
    binary.touch(mode=0o700)
    entry = {"implementation": "cpython", "variant": "default", "version": "3.14.1"}
    inventory = [{**entry, "path": path} for path in ("absent", ".", binary.name)]
    monkeypatch.setattr(subprocess, "check_output", lambda *a, **kw: json.dumps(inventory))
    assert interpreters() == {"3.14": str(binary.absolute())}


def test_failed_probe_is_not_a_matching_error(tmp_path: Path) -> None:
    from witness.checks.imports import compare_imports

    (tmp_path / "m.py").write_text("import os\nos._exit(5)")
    versions, reasons = compare_imports(tmp_path, tmp_path, "m.py", (".",), 14, set())
    assert versions == []
    assert reasons[0].code == "import_unverified"


@pytest.mark.parametrize("signal", ["SystemExit(0)", "SystemExit(1)", "KeyboardInterrupt()"])
def test_interrupted_probes_are_not_matching_import_errors(tmp_path: Path, signal: str) -> None:
    from witness.checks.imports import compare_imports

    (tmp_path / "m.py").write_text(f"raise {signal}")
    versions, reasons = compare_imports(tmp_path, tmp_path, "m.py", (".",), 14, set())
    assert versions == []
    assert [r.code for r in reasons] == ["import_unverified"]


def test_matching_import_errors_are_not_successful_imports(tmp_path: Path) -> None:
    from witness.checks.imports import compare_imports

    (tmp_path / "m.py").write_text("raise ImportError('optional dependency')")
    versions, reasons = compare_imports(tmp_path, tmp_path, "m.py", (".",), 14, set())
    assert versions == []
    assert not reasons


def test_probe_snapshot_does_not_evaluate_hints() -> None:
    from types import ModuleType

    from witness.checks._probe import snapshot

    sample = ModuleType(__name__)

    class A:
        __slots__ = ("x",)

        class B:
            y = 2

        x: int

    vars(sample)["A"] = A
    vars(sample)["__annotate__"] = lambda: None
    result = snapshot(sample)
    assert result["A"]["slots"] == ("x",)
    assert "y" in result["A.B"]["keys"]
    assert "__annotate__" not in result
    assert "__annotations__" not in result["A"]["keys"]


def test_probe_reports_errors_and_checks_origin(tmp_path: Path) -> None:
    from witness.checks._probe import probe

    with pytest.raises(ImportError, match="different file"):
        probe("statistics", str(tmp_path))
    assert "ModuleNotFoundError" in probe("missing_witness_fixture", "m.py")["error"]
    assert "surface" in probe("statistics", str(statistics.__file__))


def test_network_guard() -> None:
    from witness.checks._probe import _audit

    _audit("import", ())
    for event in ("socket.connect", "socket.getaddrinfo", "subprocess.Popen", "os.system"):
        with pytest.raises(PermissionError):
            _audit(event, ())


def test_survey_inventory(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head="raise AssertionError()")
    assert main(["survey", "--repo", str(repo), "--files", "pkg/*.py"]) == 0
    inventory = json.loads(capsys.readouterr().out)
    versions = inventory["available_versions"]
    assert versions[-4:] == ["3.11", "3.12", "3.13", "3.14"]
    assert list(inventory["interpreters"]) == versions
    assert all(Path(path).is_absolute() for path in inventory["interpreters"].values())


def test_probes_are_fresh_isolated_offline_and_do_not_pollute_stdout(tmp_path: Path) -> None:
    from witness.checks.imports import compare_imports

    source = (
        "import site, socket, sys\nprint('noise')\n"
        "assert not site.ENABLE_USER_SITE and sys.flags.isolated\n"
        "try: socket.socket()\nexcept PermissionError: pass\nelse: raise RuntimeError('network')\n"
    )
    base, head = tmp_path / "old", tmp_path / "new"
    for path in (base, head):
        path.mkdir()
        (path / "m.py").write_text(source)
    versions, reasons = compare_imports(base, head, "m.py", (".",), 13, set())
    assert not reasons
    assert versions == ["3.13", "3.14"]
    assert not list(tmp_path.rglob("__pycache__"))


@pytest.mark.parametrize(
    "before,after",
    [
        ("pass", "a = 1"),
        ("a = 1", "a = '1'"),
        ("class C: pass", "class C: x = 1"),
        ("class C: __slots__ = ('x',)", "class C: __slots__ = ('y',)"),
        ("'doc'", "'other'"),
        ("def f(): 'doc'", "def f(): 'other'"),
        ("class C: 'doc'", "class C: 'other'"),
        (
            "from dataclasses import dataclass\n@dataclass\nclass C: x = 1",
            "from dataclasses import dataclass\n@dataclass\nclass C: x: int = 1",
        ),
        (
            "from typing import NamedTuple\nclass C(NamedTuple): x: int",
            "from typing import NamedTuple\nclass C(NamedTuple): y: int",
        ),
        (
            "from typing import TypedDict\nclass C(TypedDict): x: int",
            "from typing import TypedDict\nclass C(TypedDict, total=False): x: int",
        ),
        ("raise ValueError('old')", "raise ValueError('new')"),
    ],
)
def test_import_surface(tmp_path: Path, before: str, after: str) -> None:
    from witness.checks.imports import compare_imports

    base = tmp_path / "old"
    base.mkdir()
    (base / "m.py").write_text(before)
    (tmp_path / "m.py").write_text(after)
    _, reasons = compare_imports(base, tmp_path, "m.py", (".",), 14, set())
    assert reasons
    assert "3.14" in reasons[0].message


def test_probe_writes_do_not_reach_the_checkout(tmp_path: Path) -> None:
    source = (
        "import sys\nfrom pathlib import Path\n"
        "if sys.flags.isolated: Path(__file__).with_suffix('.marker').touch()\nx = 1\n"
    )
    repo, old, new = make_repo(
        tmp_path, base=source, head=FUTURE + source.replace("x =", "x: int =")
    )
    code, cert, err = run_certify(repo, old, new, "pkg/mod.py", min_python="3.14")
    assert code == 0, (cert, err)
    assert git(repo, "status", "--porcelain") == ""


def test_raw_blobs_latin1_crlf(tmp_path: Path) -> None:
    repo, _, _ = make_repo(tmp_path, base="", head="")
    path = repo / "pkg/mod.py"
    prefix = b"# coding: latin-1\r\n'caf\xe9'\r\n"
    versions = []
    for body in (b"x = 1\r\n", b"x: int = 1\r\n"):
        path.write_bytes(prefix + body)
        git(repo, "commit", "-qam", "version")
        versions.append(git(repo, "rev-parse", "HEAD").strip())
        assert file_at(repo, versions[-1], "pkg/mod.py") == prefix + body
    code, cert, err = run_certify(repo, versions[0], versions[1], "pkg/mod.py", min_python="3.14")
    assert code == 0, (cert, err)
    assert cert is not None
    assert cert["file_sha256"] == hashlib.sha256(path.read_bytes()).hexdigest()


@pytest.mark.parametrize("function", ["median", "median_low", "median_high"])
def test_stdlib_behavior_property(tmp_path: Path, function: str) -> None:
    """Exhaustive small lists: duplicates, negatives, odd/even lengths and exceptions."""
    from witness.checks.imports import interpreters

    source = "from statistics import StatisticsError\n" + inspect.getsource(
        getattr(statistics, function)
    )
    head = FUTURE + source.replace("(data):", "(data: list[int]) -> float:")
    repo, base, new = make_repo(tmp_path, file="m.py", base=source, head=head)
    code, cert, err = run_certify(repo, base, new, "m.py", min_python="3.13")
    assert code == 0, (cert, err)
    assert cert is not None
    assert cert["imported_versions"] == ["3.13", "3.14"]
    inputs = [list(xs) for n in range(6) for xs in itertools.product((-7, 0, 3), repeat=n)]
    exercise = (
        f"\nfor xs in {inputs}:\n    try: print(repr({function}(xs)), xs)\n"
        "    except StatisticsError as e: print(type(e).__name__, str(e))\n"
    )
    available = interpreters()
    for version in cert["imported_versions"]:
        command = [available[version], "-IB", "-c"]
        expected = subprocess.check_output([*command, source + exercise])
        assert subprocess.check_output([*command, head + exercise]) == expected
