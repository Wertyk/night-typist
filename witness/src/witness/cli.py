"""Command-line entry point for the Witness."""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import sys
from dataclasses import dataclass
from importlib import metadata
from pathlib import Path
from tempfile import TemporaryDirectory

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
    mode_changes,
    run_mypy,
    run_recorder,
    run_tests,
)
from witness.checks.git import resolve_commit, resolve_inside
from witness.checks.imports import ImportMatrix, compare_imports
from witness.checks.preview import preview_commit
from witness.checks.recorder import Violation
from witness.checks.sources import repository_readers
from witness.core import (
    CompareResult,
    added_names,
    all_names,
    annotation_reader_findings,
    ast_sha256,
    classify_addition,
    comment_list,
    compare,
    dynamic_exec_findings,
    enclosing_function,
    function_summaries,
    parse_source,
    runtime_class_findings,
    singledispatch_findings,
    strip_annotations,
)
from witness.core.annotations import first_changed_hint
from witness.core.hints import hint_delta
from witness.core.names import genuine_typing_binding, import_bindings, is_future_annotations
from witness.core.readers import postponement_findings
from witness.core.syntax import Source, preserved_preamble
from witness.errors import WitnessError
from witness.survey import survey

SCHEMA_VERSION = 1
_EXIT_CODES = {"certified": 0, "rejected": 1, "needs_human": 3}


@dataclass(frozen=True)
class _EvidencePaths:
    """Keep selections checkout-relative so the same paths work on head and base."""

    file: str
    tests: tuple[str, ...]
    python_path: tuple[str, ...]


def _parse_min_python(value: str) -> tuple[int, int]:
    try:
        major, minor = value.split(".", 1)
        version = int(major), int(minor)
        if not (3, 7) <= version <= (3, 14):
            raise ValueError(value)
        return version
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


def _has_future(tree: ast.Module) -> bool:
    return any(is_future_annotations(stmt) for stmt in tree.body)


def _check_future_import(
    base: ast.Module, head: ast.Module, minimum: tuple[int, int], reasons: list[Reason]
) -> bool:
    if minimum >= (3, 14) or _has_future(head):
        return True
    changed = first_changed_hint(base, head)
    if changed is None:
        return True
    label, hint = changed
    function = enclosing_function(head, hint.lineno)
    reasons.append(
        Reason(
            code="missing_future_import",
            message=(
                f"Python {minimum[0]}.{minimum[1]} may evaluate the new hint `{ast.unparse(hint)}` "
                f"for {label} at import time. Add `from __future__ import annotations` at the "
                "top of the file, after the module docstring and before other imports or code."
            ),
            line=hint.lineno,
            function=function,
        )
    )
    return False


def _addition_reason(code: str, addition: ast.stmt) -> Reason:
    line = addition.lineno
    if any(isinstance(item, ast.alias) and item.name == "*" for item in ast.walk(addition)):
        message = "Replace the star import with explicit imports of only the names the hints need."
    elif code == "name_collision":
        message = "Choose an unused alias; this name already occurs in the file or is a builtin."
    elif code == "unavailable_import" and isinstance(addition, ast.Assign):
        message = (
            f"`{ast.unparse(addition)}` evaluates its TypeVar arguments at import time. "
            "Use bounds, constraints and keywords supported by --min-python."
        )
    elif code == "unavailable_import":
        message = f"Replace `{ast.unparse(addition)}` with an import available on --min-python."
    else:
        message = (
            "Remove the added code. Only hint imports, an import-only TYPE_CHECKING block "
            "and private TypeVar declarations may accompany the hints."
        )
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
                    f"Restore the original file mode for {', '.join(modes)}. "
                    "Only annotation edits to one file are allowed."
                ),
                line=None,
                function=None,
            )
        )
    all_paths = {e.path for e in entries}
    all_paths.update(e.old_path for e in entries if e.old_path is not None)
    # A deleted or renamed target can be absent, but a typo is still a tool error.
    resolve_inside(repo, file, "--file", missing_ok=file in all_paths)
    target = [e for e in entries if e.path == file]
    if all_paths != {file} or not target:
        ok = False
        changed = ", ".join(sorted(all_paths)) or "nothing"
        reasons.append(
            Reason(
                code="scope",
                message=f"Edit only {file!r}. This change touches: {changed}.",
                line=None,
                function=None,
            )
        )
    elif target[0].status != "M":
        ok = False
        reasons.append(
            Reason(
                code="scope",
                message=f"Modify {file!r} in place; do not add, delete or rename files.",
                line=None,
                function=None,
            )
        )
    checks.append(Check(name="scope", status="passed" if ok else "failed"))
    return ok


def _check_mypy(
    repo: Path,
    paths: _EvidencePaths,
    base_dir: Path,
    head_tree: ast.Module,
    checks: list[Check],
    reasons: list[Reason],
) -> None:
    with TemporaryDirectory(prefix="witness-mypy-head-") as cache_head:
        head_errors = run_mypy(repo, paths.file, Path(cache_head), python_path=paths.python_path)
    with TemporaryDirectory(prefix="witness-mypy-base-") as cache_base:
        base_errors = run_mypy(
            base_dir, paths.file, Path(cache_base), python_path=paths.python_path
        )

    base_messages = {e.message for e in base_errors}
    new_errors = [e for e in head_errors if e.message not in base_messages]
    if new_errors:
        checks.append(Check(name="mypy", status="failed"))
        first = new_errors[0]
        function = enclosing_function(head_tree, first.line)
        reasons.append(
            Reason(
                code="mypy_error",
                message=first.guidance(function),
                line=first.line,
                function=function,
            )
        )
    else:
        checks.append(Check(name="mypy", status="passed"))


def _contradiction_message(v: Violation) -> str:
    """Describe a hint contradiction the way the change's author would read it."""

    kind = v.value_type or "unexpected value"
    article = "an" if kind[0].lower() in "aeiou" else "a"
    value = "None" if kind in ("None", "NoneType") else f"{article} {kind}"
    actions = {
        "parameter": f"received {value} for parameter {v.name}",
        "yield": f"yielded {value}",
        "send": f"was sent {value}",
        "return": f"returned {value}",
        "assignment": f"assigned {value} to {v.name}",
    }
    action = actions.get(v.kind, f"accepted {value}")
    source = f"In {v.test_id}, " if v.test_id else ""
    return f"{source}{v.function} {action}, but the hint says {v.hint}. Correct the hint."


def _reject_import(file: str, error: str, base_error: str | None, reasons: list[Reason]) -> None:
    if base_error is not None:
        raise WitnessError(f"{file} also fails to import on base: {base_error}")
    # The import error may also explain a new mypy diagnostic. Show it first.
    reasons.insert(
        0,
        Reason(
            code="import_failed",
            message=(
                f"{file} no longer imports. Correct or remove the new hint or import: {error}"
            ),
            line=None,
            function=None,
        ),
    )


def _check_tests(
    repo: Path,
    paths: _EvidencePaths,
    base_dir: Path,
    checks: list[Check],
    reasons: list[Reason],
) -> tuple[str, ...] | None:
    """Return plain failures for comparison, or None if the target failed to import."""

    head = run_tests(repo, paths.tests, paths.file, python_path=paths.python_path)
    if head.no_tests:
        raise WitnessError(f"no tests collected from {paths.tests!r}")
    if not head.passed:
        base = run_tests(base_dir, paths.tests, paths.file, python_path=paths.python_path)
        if head.import_error:
            _reject_import(paths.file, head.import_error, base.import_error, reasons)
            checks.append(Check(name="tests", status="failed"))
            return None
        if base.import_error or base.no_tests:
            raise WitnessError(
                f"cannot compare tests against base: {base.import_error or 'no tests'}"
            )
        new = next((f for f in head.failures if f not in base.failures), None)
        if new:
            reasons.append(
                Reason(
                    code="tests_failed",
                    message=f"{new} now fails. Revise the hints without changing the test or code.",
                    line=None,
                    function=None,
                )
            )
            checks.append(Check(name="tests", status="failed"))
            return head.failures
    checks.append(Check(name="tests", status="passed"))
    return head.failures


def _check_tests_and_recorder(
    repo: Path,
    paths: _EvidencePaths,
    base_dir: Path,
    checks: list[Check],
    reasons: list[Reason],
) -> set[str]:
    """Run the plain tests and the recorder; return the witnessed function qualnames."""

    failures = _check_tests(repo, paths, base_dir, checks, reasons)
    if failures is None:
        checks.append(Check(name="runtime_evidence", status="skipped"))
        return set()
    recorder = run_recorder(repo, paths.file, paths.tests, python_path=paths.python_path)
    if recorder.import_error:
        base_recorder = run_recorder(
            base_dir, paths.file, paths.tests, python_path=paths.python_path
        )
        _reject_import(paths.file, recorder.import_error, base_recorder.import_error, reasons)
        checks.append(Check(name="runtime_evidence", status="failed"))
        return set()
    if recorder.no_tests:
        raise WitnessError(f"no tests collected from {paths.tests!r}")
    if set(recorder.failures) != set(failures):
        raise WitnessError(
            "the recorder and the plain test run saw different failures: "
            f"plain={sorted(failures)} recorder={sorted(recorder.failures)}"
        )

    contradicted = [v for v in recorder.violations if v.returned]
    if contradicted:
        checks.append(Check(name="runtime_evidence", status="failed"))
        first = contradicted[0]
        reasons.append(
            Reason(
                code="hint_contradicted",
                message=_contradiction_message(first),
                line=None,
                function=first.function,
            )
        )
    else:
        checks.append(Check(name="runtime_evidence", status="passed"))

    return set(recorder.witnessed)


def _parse_trees(
    base_bytes: bytes,
    head_bytes: bytes,
    min_python: tuple[int, int],
    checks: list[Check],
    reasons: list[Reason],
) -> tuple[ast.Module, ast.Module] | None:
    """Parse both versions; return ``None`` (recording a syntax rejection) on failure."""

    try:
        base = Source.read(base_bytes)
        head = Source.read(head_bytes)
        base_tree = parse_source(base.text, min_python)
        head_tree = parse_source(head.text, min_python)
    except SyntaxError as exc:
        checks.append(Check(name="syntax", status="failed"))
        reasons.append(
            Reason(
                code="syntax_error",
                message=f"Fix the syntax for Python {min_python[0]}.{min_python[1]} "
                f"at line {exc.lineno}: {exc.msg}",
                line=exc.lineno,
                function=None,
            )
        )
        return None
    checks.append(Check(name="syntax", status="passed"))
    if not base.same_format(head) or not preserved_preamble(base_tree, head_tree):
        reasons.append(
            Reason(
                "logic_changed",
                "Restore the encoding, BOM, line endings and docstrings. "
                "Place future imports after the module docstring and before code.",
                None,
                None,
            )
        )
    _check_comments(base.text, head.text, checks, reasons)
    return base_tree, head_tree


def _check_comments(base: str, head: str, checks: list[Check], reasons: list[Reason]) -> None:
    """Comments must be byte-for-byte identical, or the change is rejected."""

    if comment_list(base) != comment_list(head):
        checks.append(Check(name="comments", status="failed"))
        reasons.append(
            Reason(
                code="comment_changed",
                message=(
                    "Restore the original comments in order. Change only annotations, "
                    "not comments or suppressions."
                ),
                line=None,
                function=None,
            )
        )
    else:
        checks.append(Check(name="comments", status="passed"))


def _check_typing_binding(head: ast.Module, addition: ast.stmt) -> bool:
    if isinstance(addition, ast.If):
        return genuine_typing_binding(head, "TYPE_CHECKING", addition.lineno)
    if isinstance(addition, ast.Assign):
        return genuine_typing_binding(head, "TypeVar", addition.lineno)
    return True


def _classify_comparison(
    comparison: CompareResult,
    base_names: set[str],
    head: ast.Module,
    min_python: tuple[int, int],
    reasons: list[Reason],
) -> set[str]:
    """Reject structural changes and return the new runtime bindings."""

    bindings = import_bindings(head)
    names: set[str] = set()
    if comparison.removals or comparison.replacements:
        reasons.append(
            Reason(
                code="logic_changed",
                message=(
                    "Restore the removed or changed code; only edit annotations and "
                    "their supporting imports or private TypeVars."
                ),
                line=comparison.first_line,
                function=comparison.first_function,
            )
        )
    for addition in comparison.additions:
        code = classify_addition(addition, base_names, min_python, bindings=bindings)
        if code is None and not _check_typing_binding(head, addition):
            code = "logic_changed"
        if code is not None:
            reasons.append(_addition_reason(code, addition))
            break
        base_names.update(added_names(addition))
        if not isinstance(addition, ast.If):
            names.update(added_names(addition))
    return names


def _check_same_program(
    base_tree: ast.Module,
    head_tree: ast.Module,
    min_python: tuple[int, int],
    checks: list[Check],
    reasons: list[Reason],
) -> set[str]:
    """Keep bare declarations in the comparison, including conditional and nested sites."""
    comparison = compare(strip_annotations(base_tree), strip_annotations(head_tree))
    changed = [*comparison.additions, *comparison.removals]
    for old, new in comparison.replacements:
        changed.extend((*new, *old))
    bare = next(
        (
            node
            for stmt in changed
            for node in ast.walk(stmt)
            if isinstance(node, ast.AnnAssign) and node.value is None
        ),
        None,
    )
    if bare:
        _check_future_import(base_tree, head_tree, min_python, reasons)
        reasons.append(
            Reason(
                "bare_annotation",
                "Remove new bare declarations and restore "
                f"`{ast.unparse(bare.target)}` to its original scope and position. "
                "Annotate an existing assignment instead.",
                bare.lineno,
                None,
            )
        )
    names = _classify_comparison(comparison, all_names(base_tree), head_tree, min_python, reasons)
    if not bare:
        _check_future_import(base_tree, head_tree, min_python, reasons)
    passed = not any(r.code in REJECTION_CODES for r in reasons)
    checks.append(Check(name="same_program", status="passed" if passed else "failed"))
    return names


def _check_runtime_readers(
    base_tree: ast.Module,
    head_tree: ast.Module,
    reasons: list[Reason],
    repo: Path,
    paths: _EvidencePaths,
    additions: set[str],
) -> None:
    """Record runtime-reader findings, which lead to needs_human unless already rejected."""

    findings = annotation_reader_findings(head_tree)
    if _has_future(head_tree) and not _has_future(base_tree):
        findings.extend(dynamic_exec_findings(head_tree))
        findings.extend(postponement_findings(base_tree))
    if not any(r.code in REJECTION_CODES for r in reasons):
        findings.extend(
            repository_readers(
                repo, paths.file, paths.python_path, base_tree, head_tree, additions, paths.tests
            )
        )
    findings.extend(runtime_class_findings(base_tree, head_tree))
    findings.extend(singledispatch_findings(base_tree, head_tree))
    for finding in findings:
        reasons.append(
            Reason(
                code="runtime_reader",
                message=f"{finding.message}. Ask a human to verify runtime behavior.",
                line=finding.line,
                function=finding.function,
            )
        )


def _run_evidence_checks(
    repo: Path,
    paths: _EvidencePaths,
    base: str,
    head_tree: ast.Module,
    checks: list[Check],
    reasons: list[Reason],
    matrix: ImportMatrix,
    additions: set[str],
) -> tuple[set[str], list[str]]:
    """Gather evidence only for structurally valid candidates."""

    if any(r.code in REJECTION_CODES for r in reasons):
        checks.extend(
            [
                Check(name="imports", status="skipped"),
                Check(name="mypy", status="skipped"),
                Check(name="tests", status="skipped"),
                Check(name="runtime_evidence", status="skipped"),
            ]
        )
        return set(), []
    for tests in paths.tests:
        resolve_inside(repo, tests, "--tests")
    with TemporaryDirectory(prefix="witness-base-") as directory:
        base_dir = export_tree(repo, base, Path(directory))
        # A target can write files during import. Neither the checkout nor the
        # base copy used by the tests should inherit a probe's side effects.
        with TemporaryDirectory(prefix="witness-imports-") as temp:
            before = export_tree(repo, base, Path(temp) / "base")
            after = export_tree(repo, head_sha(repo), Path(temp) / "head")
            versions, findings = compare_imports(
                before, after, paths.file, paths.python_path, matrix, additions
            )
        checks.append(Check("imports", "failed" if findings else "passed"))
        _check_mypy(repo, paths, base_dir, head_tree, checks, reasons)
        witnessed = _check_tests_and_recorder(repo, paths, base_dir, checks, reasons)
        if not any(r.code in REJECTION_CODES for r in reasons):
            reasons.extend(findings)
        else:
            reasons.extend(r for r in findings if r.code == "import_failed")
        return witnessed, versions


def certify(args: argparse.Namespace) -> Certificate:
    repo = Path(args.repo).resolve()
    file: str = args.file
    args = argparse.Namespace(**vars(args))
    base = args.base = resolve_commit(repo, args.base)
    head = args.head = resolve_commit(repo, args.head)
    min_python: tuple[int, int] = args.min_python
    matrix = ImportMatrix.parse(min_python[1], args.static_only, args.interpreter)
    paths = _EvidencePaths(file, tuple(args.tests or ["tests"]), tuple(args.python_path or ["."]))

    checks: list[Check] = []
    reasons: list[Reason] = []

    actual_head = head_sha(repo)
    if actual_head != head:
        raise WitnessError(f"`{repo}` is at {actual_head}, not the requested head {head}")
    ensure_clean(repo)

    if not _check_scope(repo, file, base, head, checks, reasons):
        # An addition or deletion has no blob on one side. It is still a scope
        # rejection, not a failed attempt to read a nonexistent version.
        target = repo / file
        content = target.read_bytes() if target.is_file() else b""
        return _certificate(args, content, "rejected", checks, reasons, min_python, [], 0, None)

    base_bytes = file_at(repo, base, file)
    head_bytes = file_at(repo, head, file)

    trees = _parse_trees(base_bytes, head_bytes, min_python, checks, reasons)
    if trees is None:
        return _certificate(args, head_bytes, "rejected", checks, reasons, min_python, [], 0, None)
    base_tree, head_tree = trees

    additions = _check_same_program(base_tree, head_tree, min_python, checks, reasons)
    hints = hint_delta(base_tree, head_tree)
    for line, message in hints.unknown:
        reasons.append(Reason("unknown_name", message, line, enclosing_function(head_tree, line)))
    _check_runtime_readers(base_tree, head_tree, reasons, repo, paths, additions)

    summaries = function_summaries(head_tree)
    witnessed, versions = _run_evidence_checks(
        repo, paths, base, head_tree, checks, reasons, matrix, additions
    )

    functions = [
        FunctionRecord(
            qualname=s.qualname,
            line=s.line,
            annotated=s.annotated,
            witnessed=s.qualname in witnessed,
            any_places=hints.any_places[s.line],
        )
        for s in summaries
    ]

    verdict = decide_verdict(checks, reasons)

    certificate = _certificate(
        args,
        head_bytes,
        verdict,
        checks,
        reasons,
        min_python,
        functions,
        hints.any_count,
        head_tree,
    )
    certificate.new_places = hints.new_places
    certificate.new_any_places = hints.new_any_places
    certificate.advice = hints.advice()
    certificate.imported_versions = versions
    certificate.static_only_versions = list(matrix.static_only)
    return certificate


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


def _print_reasons(certificate: Certificate) -> None:
    lines = {fn.qualname: fn.line for fn in certificate.functions}
    for reason in certificate.reasons:
        line = reason.line or lines.get(reason.function or "")
        where = certificate.file
        if line is not None:
            where += f":{line}"
        if reason.function:
            where += f" in {reason.function}"
        print(" ".join(f"{where}: {reason.message}".splitlines()))


def _print_preview(certificate: Certificate | None) -> int:
    if certificate is None:
        print("NOTHING CHANGED")
        code = 1
    else:
        print(certificate.verdict.replace("_", " ").upper())
        if certificate.verdict == "certified":
            for remark in certificate.advice:
                print(remark)
        _print_reasons(certificate)
        code = _EXIT_CODES[certificate.verdict]
    print("This is a preview. The commit will be judged again.")
    return code


def preview(args: argparse.Namespace) -> int:
    repo = Path(args.repo).resolve()
    with TemporaryDirectory(prefix="witness-preview-") as directory:
        snapshot = Path(directory).resolve()
        commits = preview_commit(repo, args.base, snapshot)
        if commits is None:
            resolve_inside(repo, args.file, "--file")
            return _print_preview(None)
        request = argparse.Namespace(**vars(args))
        request.repo = snapshot
        request.base, request.head = commits
        return _print_preview(certify(request))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="witness")
    subparsers = parser.add_subparsers(dest="command", required=True)
    hints_parser = subparsers.add_parser("hints", help="count new signature places at a merge")
    hints_parser.add_argument("--repo", type=Path, required=True)
    hints_parser.add_argument("--head", required=True)
    hints_parser.add_argument("--file", required=True)
    certify_parser = subparsers.add_parser("certify", help="certify one file change")
    compare_parser = subparsers.add_parser("compare", help="compare new hints with published stubs")
    compare_parser.add_argument("--stubs", type=Path, required=True)
    for command in (certify_parser, compare_parser):
        command.add_argument("--repo", required=True)
        command.add_argument("--base", required=True)
        command.add_argument("--head", required=True)
    preview_parser = subparsers.add_parser("preview", help="judge uncommitted changes on a copy")
    preview_parser.add_argument("--repo", default=".")
    preview_parser.add_argument("--base", default="HEAD")
    for command in (certify_parser, preview_parser, compare_parser):
        command.add_argument("--min-python", type=_parse_min_python, default=(3, 7))
    for command in (certify_parser, preview_parser):
        command.add_argument("--file", required=True)
        command.add_argument(
            "--tests", action="append", help="test path (repeatable; default: tests)"
        )
    survey_parser = subparsers.add_parser("survey", help="list functions in the checked-out commit")
    survey_parser.add_argument("--repo", required=True)
    survey_parser.add_argument("--forbid-stubs", action="append", default=[])
    for command in (survey_parser, compare_parser):
        command.add_argument("--files", action="append", required=True, metavar="GLOB")
    survey_parser.add_argument(
        "--tests", action="append", help="validate a test path without running it (repeatable)"
    )
    survey_parser.add_argument(
        "--min-python",
        type=_parse_min_python,
        help="preflight the promised matrix instead of listing all installed interpreters",
    )
    for command in (certify_parser, preview_parser, survey_parser):
        command.add_argument(
            "--interpreter",
            action="append",
            default=[],
            metavar="3.x=/absolute/path",
            help="use only the specified interpreters instead of discovering with uv (repeatable)",
        )
        command.add_argument(
            "--static-only",
            action="append",
            default=[],
            metavar="3.x",
            help="apply static rules but waive the import pair for this Python (repeatable)",
        )
    for command in (certify_parser, preview_parser, survey_parser, compare_parser):
        command.add_argument(
            "--python-path", action="append", help="source root (repeatable; default: .)"
        )
    return parser


def _check_environment(packages: list[str]) -> None:
    for package in packages:
        try:
            metadata.distribution(package)
        except metadata.PackageNotFoundError:
            continue
        raise WitnessError(f"stub package {package} is installed in the Witness environment")


def _merged_hints(repo: Path, head: str, file: str) -> dict[str, list[str]]:
    sha = resolve_commit(repo, head)
    before = ast.parse(file_at(repo, sha + "^", file))
    after = ast.parse(file_at(repo, sha, file))
    delta = hint_delta(before, after)
    return {"new_places": delta.new_places, "new_any_places": delta.new_any_places}


def _checkout_selections(args: argparse.Namespace) -> None:
    # Adapters send absolute path operands. Keep Git names relative and rebind
    # each selection in the appropriate checkout (preview, base or head).
    repo = Path(args.repo).absolute()

    def relative(value: str) -> str:
        path = Path(value)
        if not path.is_absolute():
            return value
        if not path.is_relative_to(repo) or ".." in path.parts:
            raise WitnessError(f"{value!r} is outside the checkout")
        return str(path.relative_to(repo))

    if hasattr(args, "file"):
        args.file = relative(args.file)
    if getattr(args, "tests", None):
        args.tests = [relative(p) for p in args.tests]
    if getattr(args, "python_path", None):
        args.python_path = [relative(p) for p in args.python_path]


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        _checkout_selections(args)
        if args.command == "compare":
            from witness.compare import compare_hints

            report = compare_hints(
                Path(args.repo),
                args.base,
                args.head,
                args.files,
                args.stubs,
                args.python_path or ["."],
                args.min_python,
            )
            print(json.dumps(report, indent=2))
            return 0
        if args.command == "hints":
            print(json.dumps(_merged_hints(args.repo, args.head, args.file)))
            return 0
        if args.command == "survey":
            _check_environment(args.forbid_stubs)
            matrix = None
            if args.min_python or args.interpreter or args.static_only:
                matrix = ImportMatrix.parse(
                    (args.min_python or (3, 7))[1], args.static_only, args.interpreter
                )
            inventory = survey(
                Path(args.repo), args.files, args.python_path or ["."], args.tests or [], matrix
            )
            print(json.dumps(inventory, indent=2))
            return 0
        if args.command == "preview":
            return preview(args)
        certificate = certify(args)
    except Exception as exc:  # a tool error or crash is always 2, never a verdict
        print(f"witness failed: {exc}", file=sys.stderr)
        return 2

    print(json.dumps(certificate.to_dict(), indent=2))
    return _EXIT_CODES[certificate.verdict]


if __name__ == "__main__":
    raise SystemExit(main())
