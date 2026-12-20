"""Subprocess helpers shared by the checks."""

from __future__ import annotations

import os
import shutil
import subprocess

from witness.errors import ToolNotFoundError, ToolTimeoutError


def run(
    argv: list[str],
    *,
    cwd: str | None = None,
    timeout: float = 300.0,
    env: dict[str, str] | None = None,
    stdin: str | None = None,
) -> subprocess.CompletedProcess[str]:
    """Run a command with text output, turning missing tools and timeouts into code 2."""

    if shutil.which(argv[0]) is None:
        raise ToolNotFoundError(f"required tool not found: {argv[0]}")
    if env is None:
        env = dict(os.environ)
    # When coverage measures subprocesses (``patch = ["subprocess"]``), point their
    # data file at the parent's directory so it is combined, not dropped in ``cwd``.
    if "COVERAGE_PROCESS_CONFIG" in env and "COVERAGE_FILE" not in env:
        env["COVERAGE_FILE"] = os.path.abspath(".coverage")
    try:
        return subprocess.run(
            argv,
            cwd=cwd,
            input=stdin,
            capture_output=True,
            text=True,
            timeout=timeout,
            env=env,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ToolTimeoutError(f"timed out after {timeout:.0f}s: {' '.join(argv)}") from exc
