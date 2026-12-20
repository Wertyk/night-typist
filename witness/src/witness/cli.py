"""Command-line entry point for the Witness."""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import sys
from importlib import metadata
from pathlib import Path

from witness.certificate import (
    REJECTION_CODES,
    Certificate,
    Check,
    FunctionRecord,
    Reason,
    Verdict,
    decide_verdict,
)
from witness.checks import (
    diff_changes,
    ensure_clean,
    export_tree,
    file_at,
    head_sha,
    make_temp_dir,
    mode_changes,
    run_mypy,
    run_recorder,
    run_tests,
)
from witness.core import (
    all_names,
    annotation_reader_findings,
    any_count,
    ast_sha256,
    bare_annotations,
    classify_addition,
    comment_list,
    compare,
    dynamic_exec_findings,
    function_summaries,
    parse_source,
    runtime_class_findings,
    singledispatch_findings,
    strip_annotations,
)
from witness.errors import WitnessError

SCHEMA_VERSION = 1


def _parse_min_python(value: str) -> tuple[int, int]:
    try:
        major, minor = value.split(".", 1)
        return (int(major), int(minor))
    except ValueError as exc:
        raise argparse.ArgumentTypeError(
            f"invalid --min-python {value!r}; expected e.g. 3.7"
        ) from exc


def _tool_versions() -> dict[str, str]:
    versions: dict[str, str] = {"python": f"{sys.version_info.major}.{sys.version_info.minor}"}
    for package in ("pytest", "mypy", "typeguard"):
        try:
            versions[package] = metadata.version(package)
        except metadata.PackageNotFoundError:
            versions[package] = "unknown"
    return versions


def _future_import_added(base_tree: ast.Module, head_tree: ast.Module) -> bool:
    def has_future(tree: ast.Module) -> bool:
        for stmt in tree.body:
            if (
                isinstance(stmt, ast.ImportFrom)
                and stmt.module == "__future__"
                and any(alias.name == "annotations" for alias in stmt.names)
            ):
                return True
        return False

    return has_future(head_tree) and not has_future(base_tree)


def _addition_reason(code: str, addition: ast.stmt) -> Reason:
    line = getattr(addition, "lineno", None)
    if code == "logic_changed":
        message = (
            "the stripped trees differ: an addition that is not an allowed import, "
            "TYPE_CHECKING block or TypeVar changed the program"
        )
    elif code == "name_collision":
        message = "an added name is already bound or used in the base file, or is a builtin"
    elif code == "unavailable_import":
        message = "an imported name does not exist in the requested --min-python"
    else:
        message = "the addition is not allowed"
    return Reason(code=code, message=message, line=line, function=None)


def _check_scope(
    repo: Path, file: str, base: str, head: str, checks: list[Check], reasons: list[Reason]
) -> bool:
    entries = diff_changes(repo, base, head)
    modes = mode_changes(repo, base, head)
    ok = True
    if modes:
        ok = False
        reasons.append(
            Reason(
                code="scope",
                message=(
                    f"the diff changes file mode for {', '.join(modes)}; only "
                    "annotation edits to one file are allowed"
                ),
                line=None,
                function=None,
            )
        )
    all_paths = {e.path for e in entries}
    all_paths.update(e.old_path for e in entries if e.old_path is not None)
    target = [e for e in entries if e.path == file]
    if all_paths != {file} or not target:
        ok = False
        changed = ", ".join(sorted(all_paths)) or "nothing"
        reasons.append(
            Reason(
                code="scope",
                message=f"the diff must touch exactly {file!r}, but it changes: {changed}",
                line=None,
                function=None,
            )
        )
    elif target[0].status != "M":
        ok = False
        reasons.append(
            Reason(
                code="scope",
                message=f"{file!r} was {target[0].status} instead of modified in place",
                line=None,
                function=None,
            )
        )
    checks.append(Check(name="scope", status="passed" if ok else "failed"))
    return ok


def _check_mypy(
    repo: Path, file: str, base: str, checks: list[Check], reasons: list[Reason]
) -> None:
    cache_head = make_temp_dir("witness-mypy-head-")
    cache_base = make_temp_dir("witness-mypy-base-")
    head_errors = run_mypy(repo, file, cache_head)
    base_dir = make_temp_dir("witness-base-")
    export_tree(repo, base, base_dir)
    base_errors = run_mypy(base_dir, file, cache_base)

    base_messages = {e.message for e in base_errors}
    new_errors = [e for e in head_errors if e.message not in base_messages]
    if new_errors:
        checks.append(Check(name="mypy", status="failed"))
        first = new_errors[0]
        reasons.append(
            Reason(
                code="mypy_error",
                message=f"mypy found a new error: {first.message}",
                line=first.line,
                function=None,
            )
        )
    else:
        checks.append(Check(name="mypy", status="passed"))


def _check_tests_and_recorder(
    repo: Path,
    file: str,
    tests: str,
    base: str,
    checks: list[Check],
    reasons: list[Reason],
) -> set[str]:
    """Run the plain tests and the recorder; return the witnessed function qualnames."""

    if not (repo / tests).exists():
        raise WitnessError(f"test path {tests!r} does not exist in {repo}")

    head_result = run_tests(repo, tests, file)
    if head_result.no_tests:
        raise WitnessError(f"no tests collected from {tests!r}")

    if head_result.passed:
        checks.append(Check(name="tests", status="passed"))
    else:
        base_dir = make_temp_dir("witness-base-")
        export_tree(repo, base, base_dir)
        base_result = run_tests(base_dir, tests, file)
        base_failures = set(base_result.failures)
        new_failures = [f for f in head_result.failures if f not in base_failures]
        if new_failures:
            checks.append(Check(name="tests", status="failed"))
            reasons.append(
                Reason(
                    code="tests_failed",
                    message=f"tests newly fail on head: {new_failures[0]}",
                    line=None,
                    function=None,
                )
            )
        else:
            checks.append(Check(name="tests", status="passed"))

    recorder = run_recorder(repo, file, tests)
    if recorder.no_tests:
        raise WitnessError(f"no tests collected from {tests!r}")
    if set(recorder.failures) != set(head_result.failures):
        raise WitnessError(
            "the recorder and the plain test run saw different failures: "
            f"plain={sorted(head_result.failures)} recorder={sorted(recorder.failures)}"
        )

    contradicted = [v for v in recorder.violations if v.returned]
    if contradicted:
        checks.append(Check(name="runtime_evidence", status="failed"))
        first = contradicted[0]
        what = first.name if first.kind == "parameter" else "return value"
        reasons.append(
            Reason(
                code="hint_contradicted",
                message=(
                    f"the hint on {first.function} for {what} is contradicted at "
                    f"runtime: the tests passed a {first.value_type} where the hint "
                    f"requires {first.hint}"
                ),
                line=None,
                function=first.function,
            )
        )
    else:
        checks.append(Check(name="runtime_evidence", status="passed"))

    return set(recorder.witnessed)


def certify(args: argparse.Namespace) -> Certificate:
    repo = Path(args.repo)
    file: str = args.file
    base: str = args.base
    head: str = args.head
    min_python: tuple[int, int] = args.min_python
    tests: str = args.tests

    checks: list[Check] = []
    reasons: list[Reason] = []

    actual_head = head_sha(repo)
    if actual_head != head:
        raise WitnessError(f"`{repo}` is at {actual_head}, not the requested head {head}")
    ensure_clean(repo)

    _check_scope(repo, file, base, head, checks, reasons)

    base_bytes = file_at(repo, base, file)
    head_bytes = file_at(repo, head, file)

    try:
        base_tree = parse_source(base_bytes.decode("utf-8"), min_python)
        head_tree = parse_source(head_bytes.decode("utf-8"), min_python)
        checks.append(Check(name="syntax", status="passed"))
    except SyntaxError as exc:
        checks.append(Check(name="syntax", status="failed"))
        reasons.append(
            Reason(
                code="syntax_error",
                message=f"the new file does not parse under Python {args.min_python}: {exc.msg}",
                line=exc.lineno,
                function=None,
            )
        )
        return _certificate(args, head_bytes, "rejected", checks, reasons, min_python, [], 0, None)

    # Comments must be byte-for-byte identical.
    if comment_list(base_bytes.decode("utf-8")) != comment_list(head_bytes.decode("utf-8")):
        checks.append(Check(name="comments", status="failed"))
        reasons.append(
            Reason(
                code="comment_changed",
                message=(
                    "comments changed; `# type: ignore`, `# noqa` and `# type:` edits "
                    "are not annotations and must not be smuggled in"
                ),
                line=None,
                function=None,
            )
        )
    else:
        checks.append(Check(name="comments", status="passed"))

    # An added bare annotation changes behaviour.
    base_bare = bare_annotations(base_tree)
    head_bare = bare_annotations(head_tree)
    for name, line in sorted(head_bare.items(), key=lambda item: item[1]):
        if name not in base_bare:
            reasons.append(
                Reason(
                    code="bare_annotation",
                    message=(
                        f"a bare annotation `{name}: ...` was added with no value; it "
                        "makes a name local or adds a dataclass field"
                    ),
                    line=line,
                    function=None,
                )
            )
    bare_ok = all(name in base_bare for name in head_bare)

    # Strip annotations from both and compare the programs.
    comparison = compare(strip_annotations(base_tree), strip_annotations(head_tree))
    base_names = all_names(base_tree)
    same_ok = not comparison.removals and not comparison.replacements
    if comparison.removals or comparison.replacements:
        same_ok = False
        reasons.append(
            Reason(
                code="logic_changed",
                message="the stripped trees differ by more than annotations: code was "
                "removed or changed",
                line=comparison.first_line,
                function=comparison.first_function,
            )
        )
    for addition in comparison.additions:
        code = classify_addition(addition, base_names, min_python)
        if code is not None:
            same_ok = False
            reasons.append(_addition_reason(code, addition))
            break
    checks.append(
        Check(
            name="same_program",
            status="passed" if same_ok and bare_ok else "failed",
        )
    )

    # Runtime readers lead to needs_human unless something is already rejected.
    findings = annotation_reader_findings(head_tree)
    if _future_import_added(base_tree, head_tree):
        findings.extend(dynamic_exec_findings(head_tree))
    findings.extend(runtime_class_findings(base_tree, head_tree))
    findings.extend(singledispatch_findings(base_tree, head_tree))
    for finding in findings:
        reasons.append(
            Reason(
                code="runtime_reader",
                message=finding.message,
                line=finding.line,
                function=finding.function,
            )
        )

    summaries = function_summaries(head_tree)
    count = any_count(head_tree)
    witnessed: set[str] = set()

    has_rejection = any(r.code in REJECTION_CODES for r in reasons)
    if has_rejection:
        checks.append(Check(name="mypy", status="skipped"))
        checks.append(Check(name="tests", status="skipped"))
        checks.append(Check(name="runtime_evidence", status="skipped"))
    else:
        _check_mypy(repo, file, base, checks, reasons)
        witnessed = _check_tests_and_recorder(repo, file, tests, base, checks, reasons)

    functions = [
        FunctionRecord(
            qualname=s.qualname,
            line=s.line,
            annotated=s.annotated,
            witnessed=s.qualname in witnessed,
        )
        for s in summaries
    ]

    verdict = decide_verdict(checks, reasons)

    return _certificate(
        args, head_bytes, verdict, checks, reasons, min_python, functions, count, head_tree
    )


def _certificate(
    args: argparse.Namespace,
    head_bytes: bytes,
    verdict: Verdict,
    checks: list[Check],
    reasons: list[Reason],
    min_python: tuple[int, int],
    functions: list[FunctionRecord],
    count: int,
    head_tree: ast.Module | None,
) -> Certificate:
    ast_sha = ast_sha256(head_tree) if head_tree is not None else ""
    return Certificate(
        schema_version=SCHEMA_VERSION,
        verdict=verdict,
        file=args.file,
        base_sha=args.base,
        head_sha=args.head,
        ast_sha256=ast_sha,
        file_sha256=hashlib.sha256(head_bytes).hexdigest(),
        min_python=f"{min_python[0]}.{min_python[1]}",
        functions=functions,
        any_count=count,
        checks=checks,
        reasons=reasons,
        tools=_tool_versions(),
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="witness")
    subparsers = parser.add_subparsers(dest="command", required=True)
    certify_parser = subparsers.add_parser("certify", help="certify one file change")
    certify_parser.add_argument("--repo", required=True)
    certify_parser.add_argument("--base", required=True)
    certify_parser.add_argument("--head", required=True)
    certify_parser.add_argument("--file", required=True)
    certify_parser.add_argument("--min-python", type=_parse_min_python, default=(3, 7))
    certify_parser.add_argument("--tests", default="tests")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        certificate = certify(args)
    except WitnessError as exc:
        print(f"witness failed: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:  # a crash is always 2, never a verdict
        print(f"witness failed: {exc}", file=sys.stderr)
        return 2

    print(json.dumps(certificate.to_dict(), indent=2))
    return {"certified": 0, "rejected": 1, "needs_human": 3}[certificate.verdict]


if __name__ == "__main__":
    raise SystemExit(main())
