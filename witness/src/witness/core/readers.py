"""Detection of code that consumes annotations at runtime. Pure: AST only."""

from __future__ import annotations

import ast
from collections.abc import Iterable, Iterator
from dataclasses import dataclass

from witness.core.annotations import Function, functions
from witness.core.bindings import Bindings, Scope, in_scope
from witness.core.names import is_future_annotations, simple_hint


@dataclass(frozen=True)
class ReaderFinding:
    message: str
    line: int | None
    function: str | None


_READERS = {
    "__annotations__",
    "__annotate__",
    "get_type_hints",
    "getfullargspec",
    "signature",
    "get_annotations",
    "from_callable",
}
_RUNTIME_DECORATORS = {
    "dataclass",
    "dataclasses.dataclass",
    "attr.s",
    "attr.attrs",
    "attrs.define",
    "attrs.frozen",
    "attrs.mutable",
    "attr.define",
    "attr.frozen",
    "attr.mutable",
}
_RUNTIME_BASES = {"NamedTuple", "TypedDict", "Protocol", "BaseModel"}


def reader(node: ast.AST, bindings: Bindings) -> str | None:
    if isinstance(node, (ast.Name, ast.Attribute)) and isinstance(node.ctx, ast.Load):
        for path in bindings.names(node):
            name = path.rpartition(".")[2]
            if name in _READERS:
                return name
    if isinstance(node, ast.Call) and len(node.args) > 1:
        key = node.args[1]
        if isinstance(key, ast.Constant) and key.value in _READERS:
            return str(key.value)
    if (
        isinstance(node, ast.Subscript)
        and isinstance(node.slice, ast.Constant)
        and node.slice.value == "__annotations__"
    ):
        return "__annotations__"
    return None


def _namespace_owner(expr: ast.expr) -> ast.expr | None:
    if isinstance(expr, ast.Attribute) and expr.attr == "__dict__":
        return expr.value
    if isinstance(expr, ast.Call) and expr.args:
        return expr.args[0]
    return None


def read_target(node: ast.AST, bindings: Bindings, callees: Iterable[str]) -> ast.expr | None:
    """The object whose annotations are read, not every name in the statement."""
    if isinstance(node, ast.Attribute) and node.attr in {"__annotations__", "__annotate__"}:
        return node.value if isinstance(node.ctx, ast.Load) else None
    if isinstance(node, ast.Call) and (
        reader(node, bindings) or any(path.rpartition(".")[2] in _READERS for path in callees)
    ):
        if node.args:
            return node.args[0]
        return next((k.value for k in node.keywords if k.arg in {"obj", "func"}), None)
    if isinstance(node, ast.Subscript) and reader(node, bindings):
        return _namespace_owner(node.value)
    return None


def annotation_reader_findings(tree: ast.Module) -> list[ReaderFinding]:
    bindings = Bindings(tree)
    return [
        ReaderFinding(f"the file reads annotations at runtime with `{name}`", node.lineno, None)
        for node in ast.walk(tree)
        if isinstance(node, ast.expr) and (name := reader(node, bindings))
    ]


def dynamic_exec_findings(tree: ast.Module) -> list[ReaderFinding]:
    bindings = Bindings(tree)
    return [
        ReaderFinding(
            f"`{name}` inherits the new future flag when compiling code", node.lineno, None
        )
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
        for name in bindings.names(node.func)
        if name.removeprefix("builtins.") in {"exec", "eval", "compile"}
    ]


def _runtime_class(node: ast.ClassDef, bindings: Bindings) -> bool:
    if _RUNTIME_DECORATORS.intersection(bindings.decorators(node)):
        return True
    for base in node.bases:
        expr = base.value if isinstance(base, ast.Subscript) else base
        if any(name.rpartition(".")[2] in _RUNTIME_BASES for name in bindings.names(expr, at=node)):
            return True
    return False


def _hints(fn: Function) -> Iterator[tuple[str, ast.expr]]:
    for arg in ast.iter_child_nodes(fn.args):
        if isinstance(arg, ast.arg) and arg.annotation:
            yield arg.arg, arg.annotation
    if fn.returns:
        yield "return", fn.returns


def _signature(fn: Function) -> list[tuple[str, str]]:
    return [(label, ast.dump(hint)) for label, hint in _hints(fn)]


def _class_hints(cls: ast.ClassDef) -> Iterator[object]:
    for node in in_scope(cls):
        if isinstance(node, (ast.AnnAssign, ast.Assign)):
            yield ast.dump(node)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            yield _signature(node)


def _classes(tree: ast.Module) -> Iterator[ast.ClassDef]:
    return (n for n in ast.walk(tree) if isinstance(n, ast.ClassDef))


def runtime_class_findings(base: ast.Module, head: ast.Module) -> list[ReaderFinding]:
    """Structural comparison preserves declaration order, even for repeated names."""
    bindings = Bindings(head)
    return [
        ReaderFinding(
            f"class `{new.name}` uses its changed annotations at runtime", new.lineno, new.name
        )
        for old, new in zip(_classes(base), _classes(head), strict=False)
        if old.name == new.name
        and _runtime_class(new, bindings)
        and list(_class_hints(old)) != list(_class_hints(new))
    ]


def _eager_hints(tree: ast.Module) -> Iterator[ast.expr]:
    for _, fn in functions(tree):
        for _, hint in _hints(fn):
            yield hint
    scopes: list[ast.Module | ast.ClassDef] = [tree, *_classes(tree)]
    for scope in scopes:
        for stmt in in_scope(scope):
            if isinstance(stmt, ast.AnnAssign):
                yield stmt.annotation


def postponement_findings(base: ast.Module) -> list[ReaderFinding]:
    bindings = Bindings(base)
    findings = [
        ReaderFinding(
            f"postponement can suppress evaluation of `{ast.unparse(hint)}`", hint.lineno, None
        )
        for hint in _eager_hints(base)
        if not simple_hint(hint)
    ]
    for cls in _classes(base):
        if _runtime_class(cls, bindings) and any(
            isinstance(n, ast.AnnAssign) for n in in_scope(cls)
        ):
            findings.append(
                ReaderFinding(
                    f"`{cls.name}` depends on fields whose evaluation would be postponed",
                    cls.lineno,
                    cls.name,
                )
            )
    return findings


def changed_functions(base: ast.Module, head: ast.Module) -> Iterator[tuple[str, Function]]:
    postponed = any(map(is_future_annotations, head.body)) and not any(
        map(is_future_annotations, base.body)
    )
    for (name, old), (other, new) in zip(functions(base), functions(head), strict=False):
        if name == other and (
            _signature(old) != _signature(new) or (postponed and _signature(old))
        ):
            yield name, new


def _class_fields(scope: Scope, prefix: str = "") -> Iterator[tuple[str, set[str], list[str]]]:
    for node in in_scope(scope):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            yield from _class_fields(node, f"{prefix}{node.name}.<locals>.")
        elif isinstance(node, ast.ClassDef):
            name = prefix + node.name
            fields = {
                n.id
                for n in in_scope(node)
                if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)
            }
            hints = [ast.dump(n) for n in in_scope(node) if isinstance(n, ast.AnnAssign)]
            yield name, fields, hints
            yield from _class_fields(node, name + ".")


def changed_class_fields(base: ast.Module, head: ast.Module) -> set[str]:
    """Method hints change the function, not the class dictionary."""
    postponed = any(map(is_future_annotations, head.body)) and not any(
        map(is_future_annotations, base.body)
    )
    return {
        name
        for (_, before, old), (name, after, new) in zip(
            _class_fields(base), _class_fields(head), strict=False
        )
        if before != after or old != new or (postponed and old)
    }


def changed_objects(base: ast.Module, head: ast.Module, module: str) -> set[str]:
    """Include the owners of changed methods, and field-only or postponed classes."""
    names = {name for name, _ in changed_functions(base, head)}
    names.update(changed_class_fields(base, head))
    objects = {module}
    for name in names:
        while name:
            objects.add(f"{module}.{name}")
            name = name.rpartition(".")[0]
    return objects


def _register(path: str) -> bool:
    return path.endswith(".register") and path not in {"atexit.register", "abc.ABCMeta.register"}


def _dispatch(fn: Function, bindings: Bindings) -> bool:
    return any(
        _register(name) or name.rpartition(".")[2] in {"singledispatch", "singledispatchmethod"}
        for name in bindings.decorators(fn)
    )


def _plain_registrar(cls: ast.ClassDef) -> bool:
    if cls.bases or cls.keywords or cls.decorator_list:
        return False
    methods = {n.name: n for n in cls.body if isinstance(n, ast.FunctionDef)}
    if methods.keys() & {"__new__", "__getattribute__", "__getattr__"}:
        return False
    fn = methods.get("register")
    return (
        fn is not None
        and not fn.decorator_list
        and not any(isinstance(n, ast.Call) for n in ast.walk(fn))
    )


def _ordinary_registries(tree: ast.Module) -> set[str]:
    """Only trust a direct, unambiguous construction of a plain local registry."""
    classes = {
        node.name for node in tree.body if isinstance(node, ast.ClassDef) and _plain_registrar(node)
    }
    stores = [
        n.id for n in ast.walk(tree) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)
    ]
    return {
        stmt.targets[0].id
        for stmt in tree.body
        if isinstance(stmt, ast.Assign)
        and isinstance(stmt.targets[0], ast.Name)
        and isinstance(stmt.value, ast.Call)
        and isinstance(stmt.value.func, ast.Name)
        and stmt.value.func.id in classes
        and stores.count(stmt.targets[0].id) == 1
    }


def _registered(tree: ast.Module, bindings: Bindings) -> set[str]:
    handlers: set[str] = set()
    ordinary = _ordinary_registries(tree)
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call) or not any(map(_register, bindings.names(node.func))):
            continue
        if (
            isinstance(node.func, ast.Attribute)
            and isinstance(node.func.value, ast.Name)
            and node.func.value.id in ordinary
            and node in bindings.at
            and bindings.at[node] is bindings.module
        ):
            continue
        for arg in [*node.args, *(k.value for k in node.keywords)]:
            handlers.update(path.rpartition(".")[2] for path in bindings.names(arg))
    return handlers


def singledispatch_findings(base: ast.Module, head: ast.Module) -> list[ReaderFinding]:
    bindings = Bindings(head)
    registered = _registered(head, bindings)
    return [
        ReaderFinding(f"`{name}` may dispatch on its changed annotations", fn.lineno, name)
        for name, fn in changed_functions(base, head)
        if fn.name in registered or _dispatch(fn, bindings)
    ]


def reads_annotations(tree: ast.Module) -> bool:
    """Survey without executing the module or requiring an annotation diff."""
    bindings = Bindings(tree)
    return bool(
        annotation_reader_findings(tree)
        or dynamic_exec_findings(tree)
        or _registered(tree, bindings)
        or any(_runtime_class(c, bindings) for c in _classes(tree))
        or any(_dispatch(fn, bindings) for _, fn in functions(tree))
    )
