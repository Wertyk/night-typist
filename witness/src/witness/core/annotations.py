"""Annotation stripping and summaries. Pure: operates on ASTs and source text only."""

from __future__ import annotations

import ast
import copy
import hashlib
from dataclasses import dataclass


def _arg_name(arg: ast.arg) -> str:
    return arg.arg


class _AnnotationStripper(ast.NodeTransformer):
    """Remove every annotation from a tree.

    - Parameter and return annotations are dropped.
    - ``AnnAssign`` with a value becomes a plain ``Assign``.
    - ``AnnAssign`` without a value (a bare annotation) is removed entirely; bare
      annotations are checked separately because stripping makes them invisible.
    """

    def _strip_args(self, args: ast.arguments) -> None:
        for arg in (
            *args.posonlyargs,
            *args.args,
            *args.kwonlyargs,
            *((args.vararg,) if args.vararg is not None else ()),
            *((args.kwarg,) if args.kwarg is not None else ()),
        ):
            arg.annotation = None

    def visit_FunctionDef(self, node: ast.FunctionDef) -> ast.AST:
        self.generic_visit(node)
        self._strip_args(node.args)
        node.returns = None
        return node

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> ast.AST:
        self.generic_visit(node)
        self._strip_args(node.args)
        node.returns = None
        return node

    def visit_Lambda(self, node: ast.Lambda) -> ast.AST:
        self.generic_visit(node)
        self._strip_args(node.args)
        return node

    def visit_AnnAssign(self, node: ast.AnnAssign) -> ast.AST | None:
        self.generic_visit(node)
        if node.value is None:
            return None
        return ast.Assign(
            targets=[node.target],
            value=node.value,
            lineno=node.lineno,
            col_offset=node.col_offset,
            end_lineno=node.end_lineno,
            end_col_offset=node.end_col_offset,
        )


def strip_annotations(tree: ast.Module) -> ast.Module:
    """Return a deep copy of ``tree`` with all annotations removed."""

    stripped = _AnnotationStripper().visit(copy.deepcopy(tree))
    assert isinstance(stripped, ast.Module)
    return stripped


def ast_sha256(tree: ast.Module) -> str:
    """SHA-256 of the stripped tree, dumped without positions."""

    stripped = strip_annotations(tree)
    ast.fix_missing_locations(stripped)
    return hashlib.sha256(ast.dump(stripped).encode("utf-8")).hexdigest()


def bare_annotations(tree: ast.Module) -> dict[str, int]:
    """Map each bare ``AnnAssign`` name (no value) to its line number."""

    result: dict[str, int] = {}
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.AnnAssign)
            and node.value is None
            and isinstance(node.target, ast.Name)
        ):
            result.setdefault(node.target.id, node.lineno)
    return result


@dataclass(frozen=True)
class FunctionSummary:
    qualname: str
    line: int
    annotated: bool


def _all_parameters(args: ast.arguments) -> list[ast.arg]:
    params = [*args.posonlyargs, *args.args]
    if args.vararg is not None:
        params.append(args.vararg)
    params.extend(args.kwonlyargs)
    if args.kwarg is not None:
        params.append(args.kwarg)
    return params


def function_summaries(tree: ast.Module) -> list[FunctionSummary]:
    """Walk every function (including nested ones and methods) in source order."""

    summaries: list[FunctionSummary] = []

    def walk_body(body: list[ast.stmt], prefix: str) -> None:
        for node in body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                qualname = f"{prefix}{node.name}" if prefix else node.name
                required = [a for a in _all_parameters(node.args) if a.arg not in ("self", "cls")]
                param_annotated = all(a.annotation is not None for a in required)
                annotated = param_annotated and node.returns is not None
                summaries.append(
                    FunctionSummary(
                        qualname=qualname,
                        line=node.lineno,
                        annotated=annotated,
                    )
                )
                walk_body(node.body, f"{qualname}.<locals>.")
            elif isinstance(node, ast.ClassDef):
                class_prefix = f"{prefix}{node.name}." if prefix else f"{node.name}."
                walk_body(node.body, class_prefix)

    walk_body(tree.body, "")
    summaries.sort(key=lambda s: s.line)
    return summaries


def _annotation_is_any(node: ast.expr | None) -> bool:
    if node is None:
        return False
    return isinstance(node, ast.Name) and node.id == "Any"


def any_count(tree: ast.Module) -> int:
    """Count explicit ``Any`` annotations (parameters, returns and assignments)."""

    count = 0
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for arg in _all_parameters(node.args):
                if _annotation_is_any(arg.annotation):
                    count += 1
            if _annotation_is_any(node.returns):
                count += 1
        elif isinstance(node, ast.AnnAssign) and _annotation_is_any(node.annotation):
            count += 1
    return count
