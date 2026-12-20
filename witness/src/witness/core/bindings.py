"""Conservative name resolution for static readers, including conditional aliases."""

from __future__ import annotations

import ast
from collections.abc import Iterator

from witness.core.annotations import Function

type Scope = ast.Module | ast.ClassDef | Function
type Aliases = dict[str, set[str]]
INSTANCE_SUFFIX = ".<instance>"
_DEFINITIONS = (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)


def in_scope(scope: Scope) -> Iterator[ast.AST]:
    """Walk compound statements but stop at nested namespaces."""
    stack: list[ast.AST] = list(reversed(scope.body))
    while stack:
        node = stack.pop()
        yield node
        if not isinstance(node, (*_DEFINITIONS, ast.Lambda)):
            stack.extend(reversed(list(ast.iter_child_nodes(node))))


def from_module(stmt: ast.ImportFrom, package: str) -> str:
    if not stmt.level:
        return stmt.module or ""
    parts = package.split(".")
    prefix = parts[: len(parts) - stmt.level + 1]
    return ".".join([*prefix, stmt.module] if stmt.module else prefix)


def dotted(expr: ast.expr) -> str:
    if isinstance(expr, ast.Name):
        return expr.id
    if isinstance(expr, ast.Attribute):
        return f"{dotted(expr.value)}.{expr.attr}"
    return ""


def _assignments(node: ast.AST) -> Iterator[tuple[str, ast.expr]]:
    if not isinstance(node, (ast.Assign, ast.AnnAssign, ast.NamedExpr)) or not node.value:
        return
    targets = node.targets if isinstance(node, ast.Assign) else [node.target]
    for target in targets:
        if isinstance(target, ast.Name):
            yield target.id, node.value


def _bindings(node: ast.AST, package: str) -> Iterator[tuple[str, str | ast.expr]]:
    if isinstance(node, ast.ImportFrom):
        module = from_module(node, package)
        for item in node.names:
            yield item.asname or item.name, f"{module}.{item.name}"
    elif isinstance(node, ast.Import):
        for item in node.names:
            root = item.name.partition(".")[0]
            yield (item.asname, item.name) if item.asname else (root, root)
    else:
        yield from _assignments(node)


def resolve(name: str, aliases: Aliases, module: str = "") -> set[str]:
    root, dot, rest = name.partition(".")
    default = f"{module}.{root}" if module and root else root
    return {path + dot + rest for path in aliases.get(root, {default})}


class Bindings:
    """Keep every possible origin rather than trusting the last branch visited."""

    def __init__(self, tree: ast.Module, package: str = "", *, module: str = "") -> None:
        self.at: dict[ast.AST, Aliases] = {}
        self.package = package
        self.owner = module
        self.imports: set[str] = set()
        self.classes: dict[str, ast.ClassDef] = {}
        self.functions: dict[str, Function] = {}
        self.receivers: dict[str, str] = {}
        self.module = self._index(tree, {}, module)

    def _function_scope(self, fn: Function, aliases: Aliases, owner: str) -> None:
        # A local definition hides an outer class or function of the same name.
        for definition in in_scope(fn):
            if isinstance(definition, _DEFINITIONS):
                aliases.pop(definition.name, None)
        for arg in ast.iter_child_nodes(fn.args):
            if isinstance(arg, ast.arg):
                aliases[arg.arg] = {f"{owner}.<arg>.{arg.arg}"}
        cls = owner.rpartition(".")[0]
        positional = [*fn.args.posonlyargs, *fn.args.args]
        if cls not in self.classes or not positional:
            return
        decorators = {p.rpartition(".")[2] for p in self.decorators(fn)}
        first = positional[0].arg
        key = f"{owner}.<arg>.{first}"
        if fn.name in {"__new__", "__init_subclass__"} or "classmethod" in decorators:
            aliases[first].add(cls)
            self.receivers[key] = cls
        elif "staticmethod" not in decorators:
            self.receivers[key] = cls + INSTANCE_SUFFIX

    def _index(self, scope: Scope, outer: Aliases, owner: str) -> Aliases:
        aliases = {key: set(values) for key, values in outer.items()}
        if self.owner and isinstance(scope, (ast.FunctionDef, ast.AsyncFunctionDef)):
            self._function_scope(scope, aliases, owner)
            owner += ".<locals>"
        for node in in_scope(scope):
            self.at[node] = aliases
            self._record(node, aliases, owner)
        for child in in_scope(scope):
            if isinstance(child, _DEFINITIONS):
                for decorator in child.decorator_list:
                    for part in ast.walk(decorator):
                        self.at[part] = aliases
                self._index(child, aliases, f"{owner}.{child.name}")
        return aliases

    def _record(self, node: ast.AST, aliases: Aliases, owner: str) -> None:
        if self.owner and isinstance(node, _DEFINITIONS):
            path = f"{owner}.{node.name}"
            aliases.setdefault(node.name, set()).add(path)
            if isinstance(node, ast.ClassDef):
                self.classes[path] = node
            else:
                self.functions[path] = node
        for key, value in _bindings(node, self.package):
            origins = {value} if isinstance(value, str) else self.values(value, at=node)
            if isinstance(node, ast.Import):
                self.imports.update(origins)
            aliases.setdefault(key, set()).update(origins)

    def names(self, expr: ast.expr, *, at: ast.AST | None = None) -> set[str]:
        aliases = self.at.get(at or expr)
        return resolve(dotted(expr), self.module if aliases is None else aliases, self.owner)

    def module_key(self, expr: ast.expr, at: ast.AST) -> ast.expr | None:
        if isinstance(expr, ast.Subscript) and "sys.modules" in self.names(expr.value, at=at):
            return expr.slice
        if isinstance(expr, ast.Call) and expr.args:
            loaders = {
                "sys.modules.get",
                "importlib.import_module",
                "__import__",
                "builtins.__import__",
                f"{self.owner}.__import__",
            }
            if loaders & self.names(expr.func, at=at):
                return expr.args[0]
        return None

    def values(self, expr: ast.expr, *, at: ast.AST | None = None) -> set[str]:
        """Keep the origin of a module or constructed object through aliases and arguments."""
        site = at or expr
        if not self.owner:
            return self.names(expr, at=site)
        if key := self.module_key(expr, site):
            if isinstance(key, ast.Constant) and isinstance(key.value, str):
                self.imports.add(key.value)
                return {key.value}
            if f"{self.owner}.__name__" in self.names(key, at=site):
                return {self.owner}
            return {"<module>"}
        if isinstance(expr, ast.Call):
            return self._call_result(expr, site)
        if isinstance(expr, ast.Attribute):
            if expr.attr == "__class__":
                return self._types(expr.value, site)
            return {f"{p}.{expr.attr}" for p in self._receivers(expr.value, site)}
        if isinstance(expr, (ast.Lambda, ast.Constant, ast.List, ast.Dict, ast.Tuple, ast.Set)):
            return {"<literal>"}
        return self.names(expr, at=site)

    def _receivers(self, expr: ast.expr, site: ast.AST) -> set[str]:
        return {self.receivers.get(p, p) for p in self.values(expr, at=site)}

    def _call_result(self, expr: ast.Call, site: ast.AST) -> set[str]:
        paths = self._receivers(expr.func, site)
        if paths == {f"{self.owner}.type"} and len(expr.args) == 1:
            return self._types(expr.args[0], site)
        return {p.removesuffix(".__new__") + INSTANCE_SUFFIX for p in paths}

    def _types(self, expr: ast.expr, site: ast.AST) -> set[str]:
        return {
            p.removesuffix(INSTANCE_SUFFIX) if p.endswith(INSTANCE_SUFFIX) else p + ".__class__"
            for p in self._receivers(expr, site)
        }

    def decorators(self, node: Function | ast.ClassDef) -> Iterator[str]:
        for expr in node.decorator_list:
            yield from self.names(expr.func if isinstance(expr, ast.Call) else expr, at=node)
