"""Structural comparison of two stripped trees. Pure: AST only."""

from __future__ import annotations

import ast
import difflib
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


def _identity(stmt: ast.stmt) -> tuple[object, ...]:
    """A coarse key for matching statements that refer to the same entity.

    Two statements with the same identity but different dumps are a replacement
    (the entity changed in place); statements with no matching identity are
    removals (base only) or additions (head only).
    """

    if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
        return (type(stmt).__name__, stmt.name)
    if isinstance(stmt, ast.ImportFrom):
        return ("ImportFrom", stmt.module, tuple(sorted(a.name for a in stmt.names)))
    if isinstance(stmt, ast.Import):
        return ("Import", tuple(sorted(a.name for a in stmt.names)))
    if (
        isinstance(stmt, ast.Assign)
        and len(stmt.targets) == 1
        and isinstance(stmt.targets[0], ast.Name)
    ):
        return ("Assign", stmt.targets[0].id)
    if isinstance(stmt, ast.If) and isinstance(stmt.test, ast.Name):
        return ("If", stmt.test.id)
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


def compare(base: ast.Module, head: ast.Module) -> CompareResult:
    """Compare two already-stripped trees at module level.

    ``same`` is true when the module bodies match exactly. Otherwise the difference is
    decomposed into statements that only exist in ``head`` (candidate allowed
    additions), statements that only exist in ``base`` (removals), and pairs of
    statements that changed in place (replacements).
    """

    base_ids = [_identity(stmt) for stmt in base.body]
    head_ids = [_identity(stmt) for stmt in head.body]
    matcher = difflib.SequenceMatcher(None, base_ids, head_ids, autojunk=False)

    additions: list[ast.stmt] = []
    removals: list[ast.stmt] = []
    replacements: list[tuple[tuple[ast.stmt, ...], tuple[ast.stmt, ...]]] = []

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            # Same identity; still detect content that changed in place.
            for k in range(i2 - i1):
                base_stmt = base.body[i1 + k]
                head_stmt = head.body[j1 + k]
                if ast.dump(base_stmt) != ast.dump(head_stmt):
                    replacements.append(((base_stmt,), (head_stmt,)))
        elif tag == "delete":
            removals.extend(base.body[i1:i2])
        elif tag == "insert":
            additions.extend(head.body[j1:j2])
        elif tag == "replace":
            # Different identities: the base statements are removals, the head
            # statements are additions.
            removals.extend(base.body[i1:i2])
            additions.extend(head.body[j1:j2])

    if not additions and not removals and not replacements:
        return CompareResult(same=True)

    first_line: int | None = None
    first_function: str | None = None
    if removals:
        first_function, first_line = _first_function_and_line(list(removals))
    elif replacements:
        removed, _ = replacements[0]
        first_function, first_line = _first_function_and_line(list(removed))
    else:
        first_function, first_line = _first_function_and_line(additions)

    return CompareResult(
        same=False,
        additions=tuple(additions),
        removals=tuple(removals),
        replacements=tuple(replacements),
        first_line=first_line,
        first_function=first_function,
    )
