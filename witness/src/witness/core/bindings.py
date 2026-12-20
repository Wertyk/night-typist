"""Conservative name resolution for static readers, including conditional aliases."""

from __future__ import annotations

import ast
from collections.abc import Iterator

from witness.core.annotations import Function

type Scope = ast.Module | ast.ClassDef | Function
type Aliases = dict[str, set[str]]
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


def _bindings(node: ast.AST, package: str) -> Iterator[tuple[str, str]]:
    if isinstance(node, ast.ImportFrom):
        module = from_module(node, package)
        for item in node.names:
            yield item.asname or item.name, f"{module}.{item.name}"
    elif isinstance(node, ast.Import):
        for item in node.names:
            root = item.name.partition(".")[0]
            yield (item.asname, item.name) if item.asname else (root, root)
    elif isinstance(node, (ast.Assign, ast.AnnAssign, ast.NamedExpr)) and node.value:
        for target in node.targets if isinstance(node, ast.Assign) else [node.target]:
            if isinstance(target, ast.Name):
                yield target.id, dotted(node.value)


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
        self.module = self._index(tree, {}, module)

    def _index(self, scope: Scope, outer: Aliases, owner: str) -> Aliases:
        aliases = {key: set(values) for key, values in outer.items()}
        if self.owner and isinstance(scope, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for arg in ast.iter_child_nodes(scope.args):
                if isinstance(arg, ast.arg):
                    aliases[arg.arg] = {f"{owner}.<arg>.{arg.arg}"}
            owner += ".<locals>"
        for node in in_scope(scope):
            self.at[node] = aliases
            for key, name in _bindings(node, self.package):
                if isinstance(node, (ast.ImportFrom, ast.Import)):
                    origins = {name}
                else:
                    origins = resolve(name, aliases, self.owner)
                aliases.setdefault(key, set()).update(origins)
        for child in in_scope(scope):
            if isinstance(child, _DEFINITIONS):
                for decorator in child.decorator_list:
                    for part in ast.walk(decorator):
                        self.at[part] = aliases
                self._index(child, aliases, f"{owner}.{child.name}")
        return aliases

    def names(self, expr: ast.expr, *, at: ast.AST | None = None) -> set[str]:
        return resolve(dotted(expr), self.at.get(at or expr, self.module), self.owner)

    def decorators(self, node: Function | ast.ClassDef) -> Iterator[str]:
        for expr in node.decorator_list:
            yield from self.names(expr.func if isinstance(expr, ast.Call) else expr, at=node)
