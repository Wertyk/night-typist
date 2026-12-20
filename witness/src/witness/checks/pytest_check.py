"""Run plain and instrumented pytest in separate processes with the same arguments."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from witness.checks.process import run
from witness.errors import WitnessError


@dataclass(frozen=True)
class TestResult:
    passed: bool
    failures: tuple[str, ...]
    stdout: str
    no_tests: bool = False
    exit_code: int = 0
    import_error: str | None = None


def run_suite(
    directory: Path, tests: str, file: str, *, record: bool, timeout: float
) -> dict[str, Any]:
    """Use stdout for the result; never accept an output path from the caller."""

    repo = directory.resolve()
    env = dict(os.environ)
    existing = env.get("PYTHONPATH")
    env["PYTHONPATH"] = str(repo) if not existing else f"{repo}{os.pathsep}{existing}"
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    argv = [
        sys.executable,
        "-m",
        "witness.checks._recorder_runner",
        "--repo",
        str(repo),
        "--file",
        file,
        "--tests",
        tests,
    ]
    if not record:
        argv.append("--plain")
    proc = run(argv, cwd=str(repo), timeout=timeout, env=env)
    if proc.returncode != 0:
        raise WitnessError(f"test runner crashed: {proc.stderr.strip() or proc.stdout.strip()}")

    data: dict[str, Any] = json.loads(proc.stdout)
    status = data["exit_code"]
    if not data["import_error"] and (
        status not in (0, 1, 5) or (status == 1 and not data["failures"])
    ):
        raise WitnessError(f"pytest could not complete (exit {status}): {data['stdout']}")
    return data


def run_tests(
    directory: Path,
    tests: str,
    file: str,
    *,
    timeout: float = 300.0,
) -> TestResult:
    """Run ``pytest <tests> --doctest-modules <file>`` in ``directory``."""

    data = run_suite(directory, tests, file, record=False, timeout=timeout)
    return TestResult(
        passed=data["exit_code"] == 0 and not data["failures"],
        failures=tuple(data["failures"]),
        stdout=data["stdout"],
        no_tests=data["exit_code"] == 5,
        exit_code=data["exit_code"],
        import_error=data["import_error"],
    )
