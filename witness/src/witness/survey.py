"""Inventory a clean checkout without executing the modules under review."""

from __future__ import annotations

import ast
import hashlib
from pathlib import Path

from witness.checks.git import ensure_clean, head_sha, resolve_inside, tracked_files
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


def survey(repo: Path, patterns: list[str]) -> dict[str, object]:
    repo = repo.resolve()
    sha = head_sha(repo)
    ensure_clean(repo)
    for pattern in patterns:
        if Path(pattern).is_absolute() or ".." in Path(pattern).parts:
            raise WitnessError(f"--files must stay inside the checkout: {pattern!r}")
    files = [
        _survey_file(repo, path)
        for path in tracked_files(repo)
        if any(Path(path).full_match(pattern) for pattern in patterns)
    ]
    if not files:
        raise WitnessError("no tracked files matched --files")
    return {"schema_version": 1, "sha": sha, "files": files}
