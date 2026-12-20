"""Detection of code that reads annotations at runtime. Pure: AST only."""

from __future__ import annotations

import ast
from dataclasses import dataclass


@dataclass(frozen=True)
class ReaderFinding:
    message: str
    line: int | None
    function: str | None


_READER_NAMES = frozenset(
    {"__annotations__", "get_type_hints", "getfullargspec", "signature", "get_annotations"}
)


def _expr_name(node: ast.expr) -> str | None:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        parts = [node.attr]
        current: ast.expr = node.value
        while isinstance(current, ast.Attribute):
            parts.append(current.attr)
            current = current.value
        if isinstance(current, ast.Name):
            parts.append(current.id)
            return ".".join(reversed(parts))
    return None


def _reader_name(node: ast.expr) -> str | None:
    if isinstance(node, ast.Attribute) and node.attr in _READER_NAMES:
        return node.attr
    return None


def _dump(annotation: ast.expr | None) -> str:
    return ast.dump(annotation) if annotation is not None else "<none>"


def annotation_reader_findings(tree: ast.Module) -> list[ReaderFinding]:
    """Detect use of ``__annotations__``, ``get_type_hints``, ``getfullargspec``,
    ``signature`` and ``get_annotations`` anywhere in the file."""

    findings: list[ReaderFinding] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Attribute):
            name = _reader_name(node)
            if name is not None:
                findings.append(
                    ReaderFinding(
                        message=(
                            f"the file reads annotations at runtime with `{name}`; "
                            "a human must confirm the annotations are only metadata"
                        ),
                        line=node.lineno,
                        function=None,
                    )
                )
        elif isinstance(node, ast.Name) and node.id in _READER_NAMES:
            findings.append(
                ReaderFinding(
                    message=(
                        f"the file reads annotations at runtime with `{node.id}`; "
                        "a human must confirm the annotations are only metadata"
                    ),
                    line=node.lineno,
                    function=None,
                )
            )
    return findings


def dynamic_exec_findings(tree: ast.Module) -> list[ReaderFinding]:
    """Detect ``exec``, ``eval`` and ``compile`` calls, which inherit the future flag."""

    findings: list[ReaderFinding] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            name = _expr_name(node.func)
            if name in ("exec", "eval", "compile"):
                findings.append(
                    ReaderFinding(
                        message=(
                            f"the file calls `{name}`, so a new `from __future__ import "
                            "annotations` changes the behaviour of compiled code"
                        ),
                        line=node.lineno,
                        function=None,
                    )
                )
    return findings


_RUNTIME_CLASS_DECORATORS = frozenset(
    {
        "dataclass",
        "dataclasses.dataclass",
        "attr.s",
        "attr.attrs",
        "attrs.define",
        "attrs.frozen",
        "attrs.mutable",
        "attr.define",
        "attr.frozen",
    }
)

_RUNTIME_CLASS_BASES = frozenset(
    {"NamedTuple", "TypedDict", "Protocol", "BaseModel", "pydantic.BaseModel"}
)


def _decorator_name(node: ast.expr) -> str | None:
    return _expr_name(node.func if isinstance(node, ast.Call) else node)


def _is_runtime_class(node: ast.ClassDef) -> bool:
    for decorator in node.decorator_list:
        name = _decorator_name(decorator)
        if name in _RUNTIME_CLASS_DECORATORS:
            return True
    for base in node.bases:
        name = _expr_name(base.value if isinstance(base, ast.Subscript) else base)
        if name and name.removeprefix("typing.") in _RUNTIME_CLASS_BASES:
            return True
    return False


def _class_field_annotations(node: ast.ClassDef) -> dict[str, str]:
    result: dict[str, str] = {}
    for stmt in node.body:
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name):
            result[stmt.target.id] = ast.dump(stmt.annotation)
    return result


def _class_method_annotations(node: ast.ClassDef) -> dict[str, str]:
    result: dict[str, str] = {}
    for stmt in node.body:
        if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
            params = []
            for arg in (
                *stmt.args.posonlyargs,
                *stmt.args.args,
                *stmt.args.kwonlyargs,
            ):
                params.append(_dump(arg.annotation))
            if stmt.args.vararg is not None:
                params.append(_dump(stmt.args.vararg.annotation))
            if stmt.args.kwarg is not None:
                params.append(_dump(stmt.args.kwarg.annotation))
            params.append(_dump(stmt.returns))
            result[stmt.name] = "|".join(params)
    return result


def _classes_by_name(tree: ast.Module) -> dict[str, ast.ClassDef]:
    result: dict[str, ast.ClassDef] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef):
            result.setdefault(node.name, node)
    return result


def runtime_class_findings(base: ast.Module, head: ast.Module) -> list[ReaderFinding]:
    """Detect a runtime-read class whose annotations changed."""

    base_classes = _classes_by_name(base)
    findings: list[ReaderFinding] = []
    for node in ast.walk(head):
        if not isinstance(node, ast.ClassDef):
            continue
        if not _is_runtime_class(node):
            continue
        base_class = base_classes.get(node.name)
        if base_class is None:
            continue
        base_fields = _class_field_annotations(base_class)
        head_fields = _class_field_annotations(node)
        base_methods = _class_method_annotations(base_class)
        head_methods = _class_method_annotations(node)
        if base_fields != head_fields or base_methods != head_methods:
            findings.append(
                ReaderFinding(
                    message=(
                        f"class `{node.name}` reads its annotations at runtime "
                        "(dataclass, attrs, NamedTuple, TypedDict, Protocol or pydantic) "
                        "and its annotations changed"
                    ),
                    line=node.lineno,
                    function=node.name,
                )
            )
    return findings


def _is_singledispatch_function(node: ast.FunctionDef | ast.AsyncFunctionDef) -> bool:
    for decorator in node.decorator_list:
        name = _decorator_name(decorator)
        if name == "singledispatch" or name == "functools.singledispatch":
            return True
        if name is not None and name.endswith(".register"):
            return True
    return False


def reads_annotations(tree: ast.Module) -> bool:
    """Survey all potential readers, without requiring an annotation change."""

    if annotation_reader_findings(tree) or dynamic_exec_findings(tree):
        return True
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef) and _is_runtime_class(node):
            return True
        if isinstance(
            node, (ast.FunctionDef, ast.AsyncFunctionDef)
        ) and _is_singledispatch_function(node):
            return True
    return False


def _functions_by_name(tree: ast.Module) -> dict[str, ast.FunctionDef | ast.AsyncFunctionDef]:
    result: dict[str, ast.FunctionDef | ast.AsyncFunctionDef] = {}
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            result.setdefault(node.name, node)
    return result


def _function_annotation_signature(node: ast.FunctionDef | ast.AsyncFunctionDef) -> str:
    params = []
    for arg in (*node.args.posonlyargs, *node.args.args, *node.args.kwonlyargs):
        params.append(_dump(arg.annotation))
    if node.args.vararg is not None:
        params.append(_dump(node.args.vararg.annotation))
    if node.args.kwarg is not None:
        params.append(_dump(node.args.kwarg.annotation))
    params.append(_dump(node.returns))
    return "|".join(params)


def singledispatch_findings(base: ast.Module, head: ast.Module) -> list[ReaderFinding]:
    """Detect a ``singledispatch`` or ``.register`` function whose annotations changed."""

    base_funcs = _functions_by_name(base)
    findings: list[ReaderFinding] = []
    for node in ast.walk(head):
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        if not _is_singledispatch_function(node):
            continue
        base_func = base_funcs.get(node.name)
        if base_func is None:
            continue
        if _function_annotation_signature(base_func) != _function_annotation_signature(node):
            findings.append(
                ReaderFinding(
                    message=(
                        f"function `{node.name}` is dispatched on its annotations "
                        "(singledispatch or register) and its annotations changed"
                    ),
                    line=node.lineno,
                    function=node.name,
                )
            )
    return findings
