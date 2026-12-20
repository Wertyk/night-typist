"""Resolve import roots in the checkout used by this particular evidence run."""

from __future__ import annotations

import ast
import os
from collections.abc import Sequence
from pathlib import Path

from witness.checks.git import resolve_inside, tracked_files
from witness.core.readers import ReaderFinding
from witness.core.repository import repository_findings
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


def _test_file(path: Path, tests: Sequence[str]) -> bool:
    if path.name == "conftest.py" or path.match("test_*.py") or path.match("*_test.py"):
        return True
    if {"test", "tests"}.intersection(path.parts[:-1]):
        return True
    return any(Path(test).parts and path.is_relative_to(test) for test in tests)


def repository_readers(
    repo: Path,
    file: str,
    python_path: Sequence[str],
    base: ast.Module,
    head: ast.Module,
    additions: set[str],
    tests: Sequence[str] = (),
) -> list[ReaderFinding]:
    """Include consumers outside source roots (e.g. scripts), never import them."""
    roots = source_roots(repo, python_path)
    target = module_name(resolve_inside(repo, file, "--file"), roots)
    modules: dict[str, ast.Module] = {target: head}
    packages: set[str] = set()
    test_modules: set[str] = set()
    findings: list[ReaderFinding] = []
    for path in tracked_files(repo):
        if not path.endswith(".py"):
            continue
        source = resolve_inside(repo, path, "Python source")
        if source.name == "__init__.py" and source.parent in (*roots, repo):
            continue
        name = module_name(source, (*roots, repo))
        if source.name == "__init__.py":
            packages.add(name)
        if path == file:
            continue
        if _test_file(Path(path), tests):
            test_modules.add(name)
        try:
            modules[name] = ast.parse(source.read_bytes(), filename=path)
        except SyntaxError, ValueError:
            findings.append(
                ReaderFinding(f"cannot check readers in unparseable `{path}`", None, None)
            )
    return findings + repository_findings(base, target, modules, additions, packages, test_modules)
