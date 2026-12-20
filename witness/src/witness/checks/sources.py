"""Resolve import roots in the checkout used by this particular evidence run."""

from __future__ import annotations

import os
from collections.abc import Sequence
from pathlib import Path

from witness.checks.git import resolve_inside, tracked_files
from witness.errors import WitnessError


def source_roots(repo: Path, python_path: Sequence[str]) -> tuple[Path, ...]:
    roots = tuple(resolve_inside(repo, path, "--python-path") for path in python_path)
    if any(os.pathsep in str(root) for root in roots):
        raise WitnessError(f"--python-path directories cannot contain {os.pathsep!r}")
    return roots


def matching_files(repo: Path, patterns: Sequence[str], roots: tuple[Path, ...]) -> list[str]:
    """Select tracked files once, in path order, with survey's checkout-relative globs."""

    for pattern in patterns:
        if Path(pattern).is_absolute() or ".." in Path(pattern).parts:
            raise WitnessError(f"--files must stay inside the checkout: {pattern!r}")
    files = [
        path
        for path in tracked_files(repo)
        if any((repo / path).is_relative_to(root) for root in roots)
        and any(Path(path).full_match(pattern) for pattern in patterns)
    ]
    if not files:
        raise WitnessError("no tracked files matched --files")
    return files


def module_name(target: Path, roots: tuple[Path, ...]) -> str:
    # Match mypy's --explicit-package-bases: the nearest containing root wins.
    for parent in target.parents:
        if parent in roots:
            path = target.relative_to(parent).with_suffix("")
            if path.name == "__init__":
                path = path.parent
            if path.parts:
                return ".".join(path.parts)
    raise WitnessError(f"cannot derive a module for {target} from --python-path")
