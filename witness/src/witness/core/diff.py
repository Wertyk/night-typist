"""Structural comparison of two stripped trees. Pure: AST only."""

from __future__ import annotations

import ast
import copy
import difflib
from collections.abc import Iterator
from dataclasses import dataclass


@dataclass(frozen=True)
class CompareResult:
    same: bool
    additions: tuple[ast.stmt, ...] = ()
    removals: tuple[ast.stmt, ...] = ()
    replacements: tuple[tuple[tuple[ast.stmt, ...], tuple[ast.stmt, ...]], ...] = ()
    first_line: int | None = None
    first_function: str | None = None


def _qualname_of(node: ast.stmt) -> str | None:
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        return node.name
    if isinstance(node, ast.ClassDef):
        return node.name
    return None


def _identity(stmt: ast.stmt) -> tuple[str, object]:
    """A coarse key for matching statements that refer to the same entity.

    Two statements with the same identity but different dumps are a replacement
    (the entity changed in place); statements with no matching identity are
    removals (base only) or additions (head only).
    """

    if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
        return (type(stmt).__name__, stmt.name)
    if isinstance(stmt, ast.ImportFrom):
        names = tuple(sorted(a.name for a in stmt.names))
        return ("ImportFrom", (stmt.module, names))
    if isinstance(stmt, ast.Import):
        return ("Import", tuple(sorted(a.name for a in stmt.names)))
    if (
        isinstance(stmt, ast.Assign)
        and len(stmt.targets) == 1
        and isinstance(stmt.targets[0], ast.Name)
    ):
        return ("Assign", stmt.targets[0].id)
    if isinstance(stmt, ast.If) and isinstance(stmt.test, ast.Name):
        return ("If", ast.dump(stmt))
    return ("other", ast.dump(stmt))


def _first_function_and_line(body: list[ast.stmt]) -> tuple[str | None, int | None]:
    for node in body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            return node.name, node.lineno
        if isinstance(node, ast.ClassDef):
            for sub in node.body:
                if isinstance(sub, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    return f"{node.name}.{sub.name}", sub.lineno
    return None, None


def _decompose(
    matcher: difflib.SequenceMatcher[tuple[str, object]], base: ast.Module, head: ast.Module
) -> tuple[
    list[ast.stmt],
    list[ast.stmt],
    list[tuple[tuple[ast.stmt, ...], tuple[ast.stmt, ...]]],
]:
    """Split the two module bodies into additions, removals and replacements."""

    additions: list[ast.stmt] = []
    removals: list[ast.stmt] = []
    replacements: list[tuple[tuple[ast.stmt, ...], tuple[ast.stmt, ...]]] = []

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            _record_in_place_changes(base, head, i1, j1, i2 - i1, replacements)
        elif tag == "delete":
            removals.extend(base.body[i1:i2])
        elif tag == "insert":
            additions.extend(head.body[j1:j2])
        else:
            # Different identities: the base statements are removals, the head
            # statements are additions.
            removals.extend(base.body[i1:i2])
            additions.extend(head.body[j1:j2])

    return additions, removals, replacements


def _record_in_place_changes(
    base: ast.Module,
    head: ast.Module,
    i1: int,
    j1: int,
    count: int,
    replacements: list[tuple[tuple[ast.stmt, ...], tuple[ast.stmt, ...]]],
) -> None:
    """Detect statements that kept their identity but changed content in place."""

    for k in range(count):
        base_stmt = base.body[i1 + k]
        head_stmt = head.body[j1 + k]
        if ast.dump(base_stmt) != ast.dump(head_stmt):
            replacements.append(((base_stmt,), (head_stmt,)))


def _first_change(
    additions: list[ast.stmt],
    removals: list[ast.stmt],
    replacements: list[tuple[tuple[ast.stmt, ...], tuple[ast.stmt, ...]]],
) -> tuple[str | None, int | None]:
    """Return the first differing function and line, in a stable priority order."""

    if removals:
        return _first_function_and_line(list(removals))
    if replacements:
        removed, _ = replacements[0]
        return _first_function_and_line(list(removed))
    return _first_function_and_line(additions)


def _bindings(stmt: ast.stmt) -> Iterator[ast.stmt]:
    """Split hint imports into ordered, individually comparable bindings."""
    if isinstance(stmt, ast.Import | ast.ImportFrom):
        for alias in stmt.names:
            single = copy.copy(stmt)
            single.names = [alias]
            yield single
    elif (
        isinstance(stmt, ast.If)
        and isinstance(stmt.test, ast.Name)
        and stmt.test.id == "TYPE_CHECKING"
        and not stmt.orelse
        and all(isinstance(s, ast.Import | ast.ImportFrom) for s in stmt.body)
    ):
        for child in stmt.body:
            for binding in _bindings(child):
                guard = copy.copy(stmt)
                guard.body = [binding]
                yield guard
    else:
        yield stmt


def _by_binding(tree: ast.Module) -> ast.Module:
    return ast.Module(body=[node for stmt in tree.body for node in _bindings(stmt)])


def compare(base: ast.Module, head: ast.Module) -> CompareResult:
    """Compare two already-stripped trees at module level.

    ``same`` is true when the module bodies match exactly. Otherwise the difference is
    decomposed into statements that only exist in ``head`` (candidate allowed
    additions), statements that only exist in ``base`` (removals), and pairs of
    statements that changed in place (replacements).
    """

    base, head = _by_binding(base), _by_binding(head)
    base_ids = [_identity(stmt) for stmt in base.body]
    head_ids = [_identity(stmt) for stmt in head.body]
    matcher = difflib.SequenceMatcher(None, base_ids, head_ids, autojunk=False)

    additions, removals, replacements = _decompose(matcher, base, head)
    if not additions and not removals and not replacements:
        return CompareResult(same=True)

    first_function, first_line = _first_change(additions, removals, replacements)
    return CompareResult(
        same=False,
        additions=tuple(additions),
        removals=tuple(removals),
        replacements=tuple(replacements),
        first_line=first_line,
        first_function=first_function,
    )
