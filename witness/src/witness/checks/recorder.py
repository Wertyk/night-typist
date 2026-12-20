"""Runtime evidence: run the tests under typeguard and watch for contradicted hints."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

from witness.checks.pytest_check import run_suite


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
    import_error: str | None = None


def run_recorder(
    repo: Path,
    file: str,
    tests: Sequence[str],
    *,
    python_path: Sequence[str] = (".",),
    timeout: float = 300.0,
) -> RecorderResult:
    """Run the tests once with the recorder and return every recorded violation."""

    data = run_suite(repo, tests, file, python_path=python_path, record=True, timeout=timeout)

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
    return RecorderResult(
        violations=violations,
        witnessed=witnessed,
        failures=tuple(data["failures"]),
        no_tests=data["exit_code"] == 5,
        import_error=data["import_error"],
    )
