"""Running mypy on both versions and comparing errors without line numbers."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from witness.checks.process import run
from witness.errors import WitnessError


@dataclass(frozen=True)
class MypyError:
    message: str
    line: int

    def guidance(self, function: str | None) -> str:
        """Keep mypy's text and explain how to address it with hints alone."""

        code = self.message.rpartition("[")[2].removesuffix("]")
        match code:
            case "var-annotated":
                advice = (
                    "give the assignment a hint and keep its value, e.g. `_pq: List[Any] = []`."
                )
            case "arg-type" | "return-value" | "assignment":
                where = f" in `{function}`" if function else ""
                advice = f"widen or correct the hint{where}; do not change the code."
            case "name-defined":
                advice = (
                    "import the name from `typing` or `collections.abc`, "
                    "or inside `if TYPE_CHECKING:`."
                )
            case _:
                advice = "if hints alone cannot fix this, leave out the hint that causes it."
        return f"mypy at line {self.line}: {self.message} — {advice}"


_ERROR_RE = re.compile(r"^(?P<file>[^:]+):(?P<line>\d+): (?P<kind>\w+): (?P<message>.*)$")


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
    if proc.returncode != 0 and not errors:
        raise WitnessError(f"mypy failed: {proc.stderr.strip() or proc.stdout.strip()}")
    return errors
