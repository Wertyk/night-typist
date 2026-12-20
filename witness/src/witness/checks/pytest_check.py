"""Running the repository's tests with the Witness's own interpreter."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path

from witness.checks.process import run


@dataclass(frozen=True)
class TestResult:
    passed: bool
    failures: tuple[str, ...]
    stdout: str
    no_tests: bool = False
    exit_code: int = 0


_FAILED_RE = re.compile(r"^FAILED\s+(.+?)\s+-\s+", re.MULTILINE)


def extract_failures(output: str) -> tuple[str, ...]:
    failures: list[str] = []
    for match in _FAILED_RE.finditer(output):
        failures.append(match.group(1).strip())
    return tuple(failures)


def run_tests(
    directory: Path,
    tests: str,
    file: str,
    *,
    timeout: float = 300.0,
) -> TestResult:
    """Run ``pytest <tests> --doctest-modules <file>`` in ``directory``."""

    env = dict(os.environ)
    pythonpath = str(directory)
    existing = env.get("PYTHONPATH")
    env["PYTHONPATH"] = pythonpath if not existing else f"{pythonpath}{os.pathsep}{existing}"
    env["PYTHONDONTWRITEBYTECODE"] = "1"

    proc = run(
        [
            "pytest",
            tests,
            "--doctest-modules",
            file,
            "-q",
            "--tb=no",
            "-p",
            "no:cacheprovider",
        ],
        cwd=str(directory),
        timeout=timeout,
        env=env,
    )
    failures = extract_failures(proc.stdout + "\n" + proc.stderr)
    passed = proc.returncode == 0 and not failures
    return TestResult(
        passed=passed,
        failures=failures,
        stdout=proc.stdout,
        no_tests=proc.returncode == 5,
        exit_code=proc.returncode,
    )
