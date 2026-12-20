"""Compare independent, offline imports across the promised Python versions."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from witness.certificate import Reason
from witness.checks.git import resolve_inside
from witness.checks.sources import module_name, source_roots
from witness.errors import WitnessError

_SUPPORTED = tuple(f"3.{n}" for n in range(7, 15))
_PROBE = Path(__file__).with_name("_probe.py")
_BUDGET = 3.0


def interpreters() -> dict[str, str]:
    """Inventory only: never provision a missing interpreter during certification."""
    uv = shutil.which("uv")
    if not uv:
        return {}
    # Let uv reuse its interpreter metadata, not import outcomes. Searching PATH
    # or cold-starting every patch release can consume the whole probe budget.
    try:
        raw = subprocess.check_output(
            [
                uv,
                "python",
                "list",
                "--offline",
                "--no-config",
                "--only-installed",
                "--managed-python",
                "--output-format",
                "json",
            ],
            env=dict(os.environ, PATH=""),
            stderr=subprocess.PIPE,
            timeout=_BUDGET,
        )
        paths: dict[str, str] = {}
        for entry in json.loads(raw):
            if entry["implementation"] == "cpython" and entry["variant"] == "default":
                # uv displays paths below its working directory as relative (e.g. a local HOME).
                path = Path(entry["path"]).absolute()
                if path.is_file() and os.access(path, os.X_OK):
                    paths.setdefault(entry["version"].rsplit(".", 1)[0], str(path))
        return {key: paths[key] for key in _SUPPORTED if key in paths}
    except OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError:
        return {}


@dataclass(frozen=True)
class ImportMatrix:
    """An explicit inventory replaces discovery; exemptions never change the syntax floor."""

    minimum: int
    static_only: tuple[str, ...] = ()
    paths: dict[str, str] | None = None

    @classmethod
    def parse(cls, minimum: int, static: list[str], entries: list[str]) -> ImportMatrix:
        promised = _SUPPORTED[minimum - 7 :]
        if set(static).difference(promised):
            raise WitnessError(f"--static-only must be within 3.{minimum} to 3.14")
        paths = {}
        for entry in entries:
            version, _, path = entry.partition("=")
            if version not in _SUPPORTED or not Path(path).is_absolute() or version in paths:
                raise WitnessError(
                    f"invalid --interpreter {entry!r}; expected 3.x=/absolute/path once per version"
                )
            paths[version] = path
        return cls(minimum, tuple(v for v in promised if v in static), paths or None)

    def required(self) -> dict[str, str]:
        versions = [v for v in _SUPPORTED[self.minimum - 7 :] if v not in self.static_only]
        if not versions:
            return {}
        available = interpreters() if self.paths is None else self.paths
        missing = [v for v in versions if v not in available]
        if missing:
            raise WitnessError(f"missing Python interpreter for {', '.join(missing)}")
        return {v: available[v] for v in versions}


def _run(
    python: str, version: str, target: Path, roots: tuple[Path, ...], deadline: float
) -> dict[str, Any] | None:
    name = module_name(target, roots)
    try:
        raw = subprocess.check_output(
            [python, "-IBS", "--", _PROBE, version, name, target, *roots],
            cwd=target.parent,
            env={},
            stderr=subprocess.PIPE,
            timeout=max(0, deadline - time.monotonic()),
        )
        result: dict[str, Any] = json.loads(raw)
    except OSError as exc:
        raise WitnessError(f"cannot start Python {version} interpreter: {exc}") from exc
    except ValueError, subprocess.SubprocessError:
        return None
    if "wrong_interpreter" in result:
        raise WitnessError(
            f"expected Python {version} interpreter, found {result['wrong_interpreter']}"
        )
    return result


def _difference(before: dict[str, Any], after: dict[str, Any], allowed: set[str]) -> str | None:
    if "error" in before or "error" in after:
        if before == after:
            return None
        old, new = before.get("error", "ok"), after.get("error", "ok")
        return f"import outcome changed: {old} to {new}"
    left, right = before["surface"], after["surface"]
    for key in sorted(left.keys() | right.keys()):
        if key in allowed and key not in left:
            continue
        if left.get(key) != right.get(key):
            return f"runtime interface of `{key}` changed"
    return None


def _compare(
    version: str, before: dict[str, Any] | None, after: dict[str, Any] | None, allowed: set[str]
) -> Reason | None:
    if before is None or after is None:
        return Reason(
            "import_unverified",
            f"The import probe on {version} did not complete. Ask a human to verify the module.",
            None,
            None,
        )
    difference = _difference(before, after, allowed)
    if not difference:
        return None
    if "error" in after and "error" not in before:
        return Reason(
            "import_failed",
            f"Correct the new hint or import on {version}: {after['error']}",
            None,
            None,
        )
    return Reason(
        "runtime_reader",
        f"On {version}, {difference}. Ask a human to verify the change.",
        None,
        None,
    )


def compare_imports(
    base: Path,
    head: Path,
    file: str,
    python_path: tuple[str, ...],
    minimum: int | ImportMatrix,
    allowed: set[str],
) -> tuple[list[str], list[Reason]]:
    deadline = time.monotonic() + _BUDGET
    matrix = ImportMatrix(minimum) if isinstance(minimum, int) else minimum
    installed = matrix.required()
    if not installed:
        return [], []
    sides = [
        (resolve_inside(repo, file, "--file"), source_roots(repo, python_path))
        for repo in (base, head)
    ]
    imported, reasons = [], []
    with ThreadPoolExecutor(max_workers=2 * len(installed)) as pool:
        jobs = {
            v: [pool.submit(_run, python, v, path, roots, deadline) for path, roots in sides]
            for v, python in installed.items()
        }
        for v, pair in jobs.items():
            before, after = [job.result() for job in pair]
            if before and after and "surface" in before and "surface" in after:
                imported.append(v)
            if reason := _compare(v, before, after, allowed):
                reasons.append(reason)
    return imported, reasons
