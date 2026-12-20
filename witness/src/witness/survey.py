"""Inventory a clean checkout without executing the modules under review."""

from __future__ import annotations

import ast
import hashlib
from collections.abc import Sequence
from pathlib import Path

from witness.checks import imports
from witness.checks.git import ensure_clean, head_sha, resolve_inside, tracked_files
from witness.checks.sources import source_roots
from witness.core.annotations import complexity, fully_annotated, functions
from witness.core.readers import reads_annotations
from witness.errors import WitnessError


def _survey_file(repo: Path, path: str) -> dict[str, object]:
    source = resolve_inside(repo, path, "--files").read_bytes()
    entry: dict[str, object] = {"path": path, "content_hash": hashlib.sha256(source).hexdigest()}
    try:
        tree = ast.parse(source, filename=path)
    except (SyntaxError, ValueError) as exc:
        entry["error"] = str(exc)
        return entry
    entry["reads_annotations"] = reads_annotations(tree)
    entry["functions"] = [
        {
            "qualname": name,
            "line": node.lineno,
            "annotated": fully_annotated(node),
            "complexity": complexity(node),
        }
        for name, node in functions(tree, nested=False)
    ]
    return entry


def survey(
    repo: Path,
    patterns: list[str],
    python_path: Sequence[str] = (".",),
    tests: Sequence[str] = (),
    matrix: imports.ImportMatrix | None = None,
) -> dict[str, object]:
    repo = repo.resolve()
    sha = head_sha(repo)
    ensure_clean(repo)
    roots = source_roots(repo, python_path)
    for test in tests:
        resolve_inside(repo, test, "--tests")
    for pattern in patterns:
        if Path(pattern).is_absolute() or ".." in Path(pattern).parts:
            raise WitnessError(f"--files must stay inside the checkout: {pattern!r}")
    files = [
        _survey_file(repo, path)
        for path in tracked_files(repo)
        if any((repo / path).is_relative_to(root) for root in roots)
        and any(Path(path).full_match(pattern) for pattern in patterns)
    ]
    if not files:
        raise WitnessError("no tracked files matched --files")
    installed = imports.interpreters() if matrix is None else matrix.required()
    return {
        "schema_version": 1,
        "sha": sha,
        "files": files,
        "available_versions": list(installed),
        "interpreters": installed,
    }
