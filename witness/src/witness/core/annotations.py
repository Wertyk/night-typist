"""Annotation stripping and summaries. Pure: operates on ASTs and source text only."""

from __future__ import annotations

import ast
import copy
import hashlib
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass

type Function = ast.FunctionDef | ast.AsyncFunctionDef


class _AnnotationStripper(ast.NodeTransformer):
    """Remove every annotation from a tree.

    - Parameter and return annotations are dropped.
    - ``AnnAssign`` with a value becomes a plain ``Assign``.
    - ``AnnAssign`` without a value (a bare annotation) is removed entirely; bare
      annotations are checked separately because stripping makes them invisible.
    """

    def _strip_args(self, args: ast.arguments) -> None:
        for arg in _all_parameters(args):
            arg.annotation = None

    def visit_FunctionDef(self, node: Function) -> ast.AST:
        self.generic_visit(node)
        self._strip_args(node.args)
        node.returns = None
        return node

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> ast.AST:
        return self.visit_FunctionDef(node)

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


def signature(node: Function) -> dict[str, ast.expr | None]:
    """All signature places, including unannotated ones, in declaration order."""

    return {arg.arg: arg.annotation for arg in _all_parameters(node.args)} | {
        "return": node.returns
    }


def functions(tree: ast.Module, *, nested: bool = True) -> list[tuple[str, Function]]:
    """Keep Python qualnames even inside control-flow blocks."""

    def walk(node: ast.AST, prefix: str) -> Iterator[tuple[str, Function]]:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            yield prefix + node.name, node
            if not nested:
                return
            prefix += f"{node.name}.<locals>."
        elif isinstance(node, ast.ClassDef):
            prefix += f"{node.name}."
        for child in ast.iter_child_nodes(node):
            yield from walk(child, prefix)

    return sorted(walk(tree, ""), key=lambda pair: pair[1].lineno)


def fully_annotated(node: Function) -> bool:
    required = (a for a in _all_parameters(node.args) if a.arg not in ("self", "cls"))
    return node.returns is not None and all(a.annotation is not None for a in required)


def complexity(fn: Function) -> int:
    """Count paths through this body, not branches in nested definitions."""

    def branches(node: ast.AST) -> int:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            return 0
        branch = isinstance(
            node,
            (
                ast.If,
                ast.IfExp,
                ast.For,
                ast.AsyncFor,
                ast.While,
                ast.ExceptHandler,
                ast.match_case,
                ast.comprehension,
            ),
        )
        return int(branch) + sum(branches(child) for child in ast.iter_child_nodes(node))

    return 1 + sum(branches(stmt) for stmt in fn.body)


def function_summaries(tree: ast.Module) -> list[FunctionSummary]:
    """Walk every function (including nested ones and methods) in source order."""

    return [FunctionSummary(name, fn.lineno, fully_annotated(fn)) for name, fn in functions(tree)]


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


def _hint_slots(tree: ast.Module) -> dict[tuple[str, int], ast.expr]:
    """Match hint sites across added imports, shifted lines and repeated names.

    Count unannotated sites too: moving a hint from one assignment to another
    adds a new hint even if both targets and both hints have the same spelling.
    """

    counts: Counter[str] = Counter()
    slots: dict[tuple[str, int], ast.expr] = {}
    for node in ast.walk(tree):
        match node:
            case ast.arg(arg=name, annotation=hint):
                label = f"parameter {name}"
            case (
                ast.FunctionDef(name=name, returns=hint)
                | ast.AsyncFunctionDef(name=name, returns=hint)
            ):
                label = f"return of {name}"
            case ast.AnnAssign(target=target, annotation=hint, value=value):
                label = ("declaration " if value is None else "assignment to ") + ast.unparse(
                    target
                )
            case ast.Assign(targets=[target]):
                label, hint = f"assignment to {ast.unparse(target)}", None
            case _:
                continue
        counts[label] += 1
        if hint is not None:
            slots[label, counts[label]] = hint
    return slots


def first_changed_hint(base: ast.Module, head: ast.Module) -> tuple[str, ast.expr] | None:
    """Return the earliest added or modified annotation, ignoring removals."""

    before = _hint_slots(base)
    changed = (
        (key[0], hint)
        for key, hint in _hint_slots(head).items()
        if key not in before or not ast.compare(before[key], hint)
    )
    return min(changed, key=lambda pair: (pair[1].lineno, pair[1].col_offset), default=None)


def enclosing_function(tree: ast.Module, line: int) -> str | None:
    """Return the qualname of the innermost function containing ``line``."""

    for name, fn in reversed(functions(tree)):
        start = fn.decorator_list[0].lineno if fn.decorator_list else fn.lineno
        if start <= line <= (fn.end_lineno or fn.lineno):
            return name
    return None
