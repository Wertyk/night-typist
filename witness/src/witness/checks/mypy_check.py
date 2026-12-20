"""Running mypy on both versions and comparing errors without line numbers."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from witness.checks.process import run


@dataclass(frozen=True)
class MypyError:
    message: str
    line: int


_ERROR_RE = re.compile(r"^(?P<file>.*?):(?P<line>\d+): (?P<kind>\w+): (?P<message>.*)$")


def _empty_config(cache_dir: Path) -> Path:
    config = cache_dir / "mypy.ini"
    config.write_text("[mypy]\n", encoding="utf-8")
    return config


def run_mypy(
    directory: Path,
    file: str,
    cache_dir: Path,
    *,
    timeout: float = 300.0,
) -> list[MypyError]:
    """Run mypy with ``--check-untyped-defs`` on ``file`` inside ``directory``.

    A fresh, isolated cache directory is used and the repository's own mypy
    configuration is ignored.
    """

    config = _empty_config(cache_dir)
    proc = run(
        [
            "mypy",
            "--check-untyped-defs",
            "--no-incremental",
            "--cache-dir",
            str(cache_dir / "cache"),
            "--config-file",
            str(config),
            file,
        ],
        cwd=str(directory),
        timeout=timeout,
    )

    errors: list[MypyError] = []
    for line in (proc.stdout + "\n" + proc.stderr).splitlines():
        match = _ERROR_RE.match(line)
        if match is not None and match.group("kind") == "error":
            errors.append(
                MypyError(
                    message=match.group("message").strip(),
                    line=int(match.group("line")),
                )
            )
    return errors
