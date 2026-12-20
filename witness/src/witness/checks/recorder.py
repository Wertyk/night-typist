"""Runtime evidence: run the tests under typeguard and watch for contradicted hints."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path

from witness.checks.git import make_temp_dir
from witness.checks.process import run


@dataclass(frozen=True)
class Violation:
    function: str
    kind: str
    name: str | None
    value_type: str | None
    hint: str
    test_id: str | None
    returned: bool


@dataclass(frozen=True)
class RecorderResult:
    violations: tuple[Violation, ...]
    witnessed: tuple[str, ...]
    failures: tuple[str, ...] = ()
    no_tests: bool = False


def run_recorder(
    repo: Path,
    file: str,
    tests: str,
    *,
    timeout: float = 300.0,
) -> RecorderResult:
    """Run the tests once with the recorder and return every recorded violation."""

    output_dir = make_temp_dir("witness-recorder-")
    output = output_dir / "result.json"

    env = dict(os.environ)
    env["PYTHONDONTWRITEBYTECODE"] = "1"

    proc = run(
        [
            sys.executable,
            "-m",
            "witness.checks._recorder_runner",
            "--repo",
            str(repo),
            "--file",
            file,
            "--tests",
            tests,
            "--output",
            str(output),
        ],
        cwd=str(repo),
        timeout=timeout,
        env=env,
    )
    if proc.returncode != 0:
        # A failing test run is not a recorder failure; only a crash is. The runner
        # always writes its result file on success.
        if output.exists():
            data = json.loads(output.read_text(encoding="utf-8"))
        else:
            raise RuntimeError(f"recorder crashed: {proc.stderr.strip() or proc.stdout.strip()}")
    else:
        data = json.loads(output.read_text(encoding="utf-8"))

    violations = tuple(
        Violation(
            function=v["function"],
            kind=v["kind"],
            name=v.get("name"),
            value_type=v.get("value_type"),
            hint=v["hint"],
            test_id=v.get("test_id"),
            returned=bool(v.get("returned")),
        )
        for v in data["violations"]
    )
    witnessed = tuple(data["witnessed"])
    failures = tuple(data.get("failures", ()))
    no_tests = bool(data.get("no_tests", False))
    return RecorderResult(
        violations=violations, witnessed=witnessed, failures=failures, no_tests=no_tests
    )
