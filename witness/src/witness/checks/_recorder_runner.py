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
import sys
import traceback
from functools import partial
from pathlib import Path
from types import CodeType, FrameType
from typing import Any

from witness.checks.git import resolve_inside

# typeguard internals are version-sensitive; import lazily after the CLI is parsed.


def _last_line(exc: BaseException) -> str:
    return "".join(traceback.format_exception_only(exc)).strip().splitlines()[-1]


class _Tracker:
    """Use pytest reports, not the format or verbosity of its terminal summary."""

    def __init__(self, target: Path) -> None:
        self.target = target
        self.current: str | None = None
        self.failures: list[str] = []
        self.import_error: str | None = None

    def pytest_runtest_setup(self, item: Any) -> None:
        self.current = item.nodeid

    def pytest_runtest_teardown(self) -> None:
        self.current = None

    def pytest_runtest_logreport(self, report: Any) -> None:
        if report.failed:
            self.failures.append(report.nodeid)

    def pytest_exception_interact(self, node: Any, call: Any, report: Any) -> None:
        if report.when == "collect" and node.path.resolve() == self.target:
            exc = call.excinfo.value
            # pytest wraps ImportError and SyntaxError during collection.
            if isinstance(exc, node.CollectError) and exc.__cause__ is not None:
                exc = exc.__cause__
            self.import_error = _last_line(exc)


class _Recorder:
    def __init__(self, tracker: _Tracker) -> None:
        self.tracker = tracker
        self.target_file = str(tracker.target)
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

    def _on_accept(
        self, code: CodeType, _offset: int, _value: object, *, yielding: bool = False
    ) -> None:
        """A generator yield accepts the input; suspending at `await` does not."""

        if not self._is_target(code) or (yielding and code.co_flags & inspect.CO_COROUTINE):
            return
        if self._is_function(code):
            self.witnessed.add(code.co_qualname)
        frame = self._frame()
        self._finalize(id(frame) if frame is not None else None, True)

    def _on_unwind(self, code: CodeType, _offset: int, _exc: object) -> None:
        if not self._is_target(code):
            return
        frame = self._frame()
        self._finalize(id(frame) if frame is not None else None, False)

    def _finalize(self, frame_id: int | None, returned: bool) -> None:
        if frame_id is None:
            return
        pending = self.pending.pop(frame_id, [])
        for violation in pending:
            violation["returned"] = returned
            self.violations.append(violation)

    def fail_callback(self, exc: BaseException, _memo: object) -> None:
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
                "test_id": self.tracker.current,
            }
        )

    def start(self) -> None:
        monitoring = sys.monitoring
        events = monitoring.events
        monitoring.register_callback(self.tool_id, events.PY_RETURN, self._on_accept)
        monitoring.register_callback(self.tool_id, events.PY_UNWIND, self._on_unwind)
        monitoring.register_callback(
            self.tool_id, events.PY_YIELD, partial(self._on_accept, yielding=True)
        )
        monitoring.set_events(
            self.tool_id,
            events.PY_RETURN | events.PY_UNWIND | events.PY_YIELD,
        )

    def stop(self) -> None:
        sys.monitoring.set_events(self.tool_id, 0)
        sys.monitoring.free_tool_id(self.tool_id)


def _parse_violation(exc: BaseException) -> tuple[str, str | None, str | None, str]:
    # Typeguard appends the outer context last, after any bad container items.
    path = list(getattr(exc, "_path", ()))
    if not path:
        return "unknown", None, None, str(exc)
    context, _, actual = path.pop().rpartition(" (")
    value_type = actual.removesuffix(")")
    # The outer typeguard check still holds the actual annotation. Formatting it
    # keeps unions and parameterized types intact instead of quoting the error
    # for just one alternative or one element.
    tb = exc.__traceback__
    if tb is not None and "annotation" in tb.tb_frame.f_locals:
        hint = inspect.formatannotation(tb.tb_frame.f_locals["annotation"])
    else:
        hint = str(exc.args[0]).removeprefix("is not an instance of ")
    if path:
        hint += f" ({' of '.join(path)} {exc.args[0]})"
    if context.startswith("argument "):
        return "parameter", context.partition('"')[2].removesuffix('"'), value_type, hint
    if context.startswith("value assigned to "):
        return "assignment", context.removeprefix("value assigned to "), value_type, hint
    kinds = {
        "the return value": "return",
        "the yielded value": "yield",
        "the value sent to generator": "send",
    }
    return kinds.get(context, "unknown"), None, value_type, hint


def module_name_from_path(file: str) -> str:
    path = Path(file)
    parts = [p for p in path.parts if p not in ("", ".")]
    if parts[-1] == "__init__.py":
        return ".".join(parts[:-1])
    parts[-1] = Path(parts[-1]).stem
    return ".".join(parts)


def _pytest(tracker: _Tracker, tests: Path) -> int:
    import pytest

    return pytest.main(
        [
            str(tests),
            "--doctest-modules",
            str(tracker.target),
            "-q",
            "--tb=no",
            "-p",
            "no:cacheprovider",
        ],
        plugins=[tracker],
    )


def _record(repo: Path, tests: Path, tracker: _Tracker, recorder: _Recorder) -> int:
    import typeguard
    import typeguard._config as config

    config.global_config.typecheck_fail_callback = recorder.fail_callback
    module = module_name_from_path(str(tracker.target.relative_to(repo)))
    typeguard.install_import_hook(packages=[module])
    recorder.start()
    try:
        # Doctest collection can bypass the import hook. Instrument the target first.
        try:
            importlib.import_module(module)
        except Exception as exc:
            tracker.import_error = _last_line(exc)
            return 2
        return _pytest(tracker, tests)
    finally:
        recorder.stop()


def run(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True)
    parser.add_argument("--file", required=True)
    parser.add_argument("--tests", required=True)
    parser.add_argument("--plain", action="store_true")
    args = parser.parse_args(argv)

    repo = Path(args.repo).resolve()
    tracker = _Tracker(resolve_inside(repo, args.file, "--file"))
    tests = resolve_inside(repo, args.tests, "--tests")
    os.chdir(repo)
    sys.path.insert(0, str(repo))
    output = io.StringIO()
    recorder = None if args.plain else _Recorder(tracker)
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
        if recorder is None:
            exit_code = _pytest(tracker, tests)
        else:
            exit_code = _record(repo, tests, tracker, recorder)

    result = {
        "violations": recorder.violations if recorder else [],
        "witnessed": sorted(recorder.witnessed) if recorder else [],
        "failures": tracker.failures,
        "import_error": tracker.import_error,
        "stdout": output.getvalue(),
        "exit_code": exit_code,
    }
    print(json.dumps(result))
    return 0


def main() -> None:
    raise SystemExit(run(sys.argv[1:]))


if __name__ == "__main__":
    main()
