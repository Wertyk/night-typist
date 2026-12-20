"""Subprocess body for the runtime evidence recorder.

Runs the repository tests once with typeguard's import hook on the target module and
``sys.monitoring`` watching whether each call returned, yielded or raised. Violations are
recorded instead of raised, so the tests behave exactly as they always do.
"""

from __future__ import annotations

import argparse
import contextlib
import importlib
import inspect
import io
import json
import os
import re
import sys
from pathlib import Path
from types import CodeType, FrameType
from typing import Any

from witness.checks.pytest_check import extract_failures

# typeguard internals are version-sensitive; import lazily after the CLI is parsed.


class _Tracker:
    """Tracks the current pytest node id via a tiny plugin."""

    current: str | None = None

    def pytest_runtest_setup(self, item: Any) -> None:
        _Tracker.current = item.nodeid

    def pytest_runtest_teardown(self, item: Any, nextitem: Any) -> None:
        _Tracker.current = None


class _Recorder:
    def __init__(self, target_file: str) -> None:
        self.target_file = target_file
        self.pending: dict[int, list[dict[str, Any]]] = {}
        self.violations: list[dict[str, Any]] = []
        self.witnessed: set[str] = set()
        self.tool_id = self._claim_tool_id()

    @staticmethod
    def _claim_tool_id() -> int:
        for candidate in (4, 3, 0, 1, 2, 5):
            try:
                sys.monitoring.use_tool_id(candidate, "witness")
                return candidate
            except ValueError:
                continue
        raise RuntimeError("no free sys.monitoring tool id")

    def _is_target(self, code: CodeType) -> bool:
        return code.co_filename == self.target_file

    @staticmethod
    def _is_function(code: CodeType) -> bool:
        return bool(code.co_flags & inspect.CO_OPTIMIZED)

    def _frame(self) -> FrameType | None:
        frame = sys._getframe()
        # Skip this method and the monitoring callback itself: sys.monitoring
        # invokes the callback with the returning frame one link above it.
        return frame.f_back.f_back if frame.f_back is not None else None

    def _find_target_frame(self) -> FrameType | None:
        frame: FrameType | None = sys._getframe()
        while frame is not None:
            if frame.f_code.co_filename == self.target_file:
                return frame
            frame = frame.f_back
        return None

    def _on_return(self, code: CodeType, offset: int, retval: object) -> None:
        if not self._is_target(code):
            return
        if self._is_function(code):
            self.witnessed.add(code.co_qualname)
        frame = self._frame()
        self._finalize(id(frame) if frame is not None else None, True)

    def _on_unwind(self, code: CodeType, offset: int, exc: object) -> None:
        if not self._is_target(code):
            return
        frame = self._frame()
        self._finalize(id(frame) if frame is not None else None, False)

    def _on_yield(self, code: CodeType, offset: int, retval: object) -> None:
        if not self._is_target(code):
            return
        if self._is_function(code):
            self.witnessed.add(code.co_qualname)
        frame = self._frame()
        self._finalize(id(frame) if frame is not None else None, True)

    def _finalize(self, frame_id: int | None, returned: bool) -> None:
        if frame_id is None:
            return
        pending = self.pending.pop(frame_id, [])
        for violation in pending:
            violation["returned"] = returned
            self.violations.append(violation)

    def fail_callback(self, exc: BaseException, memo: object) -> None:
        frame = self._find_target_frame()
        if frame is None:
            return
        kind, name, value_type, hint = _parse_violation(exc)
        self.pending.setdefault(id(frame), []).append(
            {
                "function": frame.f_code.co_qualname,
                "kind": kind,
                "name": name,
                "value_type": value_type,
                "hint": hint,
                "test_id": _Tracker.current,
            }
        )

    def start(self) -> None:
        monitoring = sys.monitoring
        events = monitoring.events
        monitoring.register_callback(self.tool_id, events.PY_RETURN, self._on_return)
        monitoring.register_callback(self.tool_id, events.PY_UNWIND, self._on_unwind)
        monitoring.register_callback(self.tool_id, events.PY_YIELD, self._on_yield)
        monitoring.set_events(
            self.tool_id,
            events.PY_RETURN | events.PY_UNWIND | events.PY_YIELD,
        )

    def stop(self) -> None:
        sys.monitoring.set_events(self.tool_id, 0)
        sys.monitoring.free_tool_id(self.tool_id)


def _parse_violation(exc: BaseException) -> tuple[str, str | None, str | None, str]:
    path = list(getattr(exc, "_path", ()))
    args = exc.args
    core = args[0] if args else ""
    kind = "unknown"
    name: str | None = None
    value_type: str | None = None
    if path:
        first = path[0]
        if first.startswith("argument"):
            match = re.match(r'argument "([^"]*)" \(([^)]*)\)', first)
            if match:
                kind = "parameter"
                name = match.group(1)
                value_type = match.group(2)
        elif first.startswith("the return value"):
            match = re.match(r"the return value \(([^)]*)\)", first)
            if match:
                kind = "return"
                value_type = match.group(1)
    return kind, name, value_type, _extract_hint(core)


def _extract_hint(core: str) -> str:
    for pattern in (
        r"is not an instance of (.+)$",
        r"is not compatible with (.+)$",
        r"is not (.+)$",
    ):
        match = re.search(pattern, core)
        if match:
            return match.group(1)
    return core


def module_name_from_path(file: str) -> str:
    path = Path(file)
    parts = [p for p in path.parts if p not in ("", ".")]
    if parts[-1] == "__init__.py":
        return ".".join(parts[:-1])
    parts[-1] = Path(parts[-1]).stem
    return ".".join(parts)


def run(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True)
    parser.add_argument("--file", required=True)
    parser.add_argument("--tests", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args(argv)

    repo = Path(args.repo).resolve()
    target = (repo / args.file).resolve()

    import typeguard
    import typeguard._config as config

    recorder = _Recorder(str(target))
    config.global_config.typecheck_fail_callback = recorder.fail_callback
    module_name = module_name_from_path(args.file)
    typeguard.install_import_hook(packages=[module_name])
    recorder.start()

    os.chdir(repo)
    sys.path.insert(0, str(repo))
    # Import the target before pytest collects it: pytest's doctest collection
    # loads the module through a path-based loader that bypasses typeguard's
    # meta-path hook, and a first import through that path would leave the
    # module uninstrumented for every later import.
    importlib.import_module(module_name)

    try:
        import pytest

        output = io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            exit_code = pytest.main(
                [
                    args.tests,
                    "--doctest-modules",
                    args.file,
                    "-q",
                    "--tb=no",
                    "-p",
                    "no:cacheprovider",
                ],
                plugins=[_Tracker()],
            )
    finally:
        recorder.stop()

    result = {
        "violations": recorder.violations,
        "witnessed": sorted(recorder.witnessed),
        "failures": list(extract_failures(output.getvalue())),
        "no_tests": exit_code == 5,
        "exit_code": exit_code,
    }
    Path(args.output).write_text(json.dumps(result), encoding="utf-8")
    return 0


def main() -> None:
    raise SystemExit(run(sys.argv[1:]))


if __name__ == "__main__":
    main()
