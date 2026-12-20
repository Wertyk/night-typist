"""Resolve written type expressions without importing the target or evaluating strings."""

import ast
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, field

from witness.core.annotations import Function, changed_hints, functions, signature
from witness.core.bindings import Bindings, dotted, in_scope
from witness.core.names import builtins_names

_TYPING = ("typing", "typing_extensions")
_ANY = {"typing.Any", "typing_extensions.Any"}
_GENERIC = {
    "dict",
    "list",
    "set",
    "frozenset",
    "tuple",
    "type",
    "Dict",
    "List",
    "Set",
    "FrozenSet",
    "Tuple",
    "Type",
    "Callable",
    "Iterable",
    "Iterator",
    "Sequence",
    "Mapping",
    "MutableMapping",
    "MutableSequence",
    "MutableSet",
    "Collection",
    "Container",
    "Generator",
    "AsyncGenerator",
    "AsyncIterable",
    "AsyncIterator",
    "Awaitable",
    "Coroutine",
    "Deque",
    "DefaultDict",
    "Counter",
    "ChainMap",
    "OrderedDict",
    "Pattern",
    "Match",
    "ContextManager",
}


def _unquote(node: ast.expr) -> ast.expr:
    while isinstance(node, ast.Constant) and isinstance(node.value, str):
        try:
            node = ast.parse(node.value.strip(), mode="eval").body
        except SyntaxError, ValueError:
            break  # Leave malformed annotations to mypy.
    return node


def _arguments(
    node: ast.Subscript, bindings: Bindings, site: ast.AST
) -> Iterator[tuple[ast.expr, bool]]:
    names = bindings.names(node.value, at=site)
    args = node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]
    if names & {"typing.Literal", "typing_extensions.Literal"}:
        split = 0
    elif names & {"typing.Annotated", "typing_extensions.Annotated"}:
        split = 1
    else:
        split = len(args)
    for arg in args[:split]:
        yield from _references(arg, bindings, site)
    # Metadata and literal values still need bound names, but their strings
    # aren't forward references and their values aren't the type of the place.
    for value in args[split:]:
        for part in ast.walk(value):
            if isinstance(part, ast.Name):
                yield part, True


def _references(
    node: ast.expr, bindings: Bindings, site: ast.AST
) -> Iterator[tuple[ast.expr, bool]]:
    node = _unquote(node)
    if isinstance(node, (ast.Name, ast.Attribute)):
        yield node, False
    elif isinstance(node, ast.Subscript):
        yield node.value, True
        yield from _arguments(node, bindings, site)
    else:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.expr):
                yield from _references(child, bindings, site)


def _type_parameters(node: Function | ast.ClassDef) -> set[str]:
    return {
        p.name
        for p in node.type_params
        if isinstance(p, (ast.TypeVar, ast.TypeVarTuple, ast.ParamSpec))
    }


class Hints:
    def __init__(self, tree: ast.Module) -> None:
        self.bindings = Bindings(tree, module="<file>")
        self.sites = {
            hint: fn for _, fn in functions(tree) for hint in signature(fn).values() if hint
        }
        self.parameters: dict[ast.AST, set[str]] = {}
        for cls in self.bindings.classes.values():
            for member in in_scope(cls):
                self.parameters[member] = _type_parameters(cls)
        self.declared = {s.name.id for s in in_scope(tree) if isinstance(s, ast.TypeAlias)}
        self.aliases: set[str] = set()
        for stmt in in_scope(tree):
            if isinstance(stmt, (ast.Assign, ast.AnnAssign, ast.TypeAlias)) and stmt.value:
                self._alias(stmt)

    def _alias(self, stmt: ast.Assign | ast.AnnAssign | ast.TypeAlias) -> None:
        if not isinstance(
            stmt.value, (ast.Name, ast.Attribute, ast.Subscript, ast.BinOp)
        ) or not self.contains_any(stmt.value):
            return
        if isinstance(stmt, ast.TypeAlias):
            self.aliases.add(stmt.name.id)
            return
        targets = stmt.targets if isinstance(stmt, ast.Assign) else [stmt.target]
        self.aliases.update(t.id for t in targets if isinstance(t, ast.Name))

    def references(self, hint: ast.expr) -> Iterator[tuple[ast.expr, set[str]]]:
        site = self.sites.get(hint, hint)
        for ref, check_only in _references(hint, self.bindings, site):
            if not check_only:
                yield ref, self.bindings.names(ref, at=site)

    def contains_any(self, hint: ast.expr) -> bool:
        for ref, origins in self.references(hint):
            if origins & _ANY:
                return True
            if isinstance(ref, ast.Name) and ref.id in self.aliases:
                return True
            if "<file>.Any" in origins and "Any" not in self.bindings.module:
                return True  # Preserve counts for legacy files with an unbound Any.
        return False

    def bare(self, hint: ast.expr) -> bool:
        for _, origins in self.references(hint):
            for path in origins:
                module, _, name = path.rpartition(".")
                if (
                    module in (*_TYPING, "collections.abc", "builtins", "<file>")
                    and name in _GENERIC
                ):
                    return True
        return False

    def unknown(self, hint: ast.expr) -> Iterator[str]:
        site = self.sites.get(hint, hint)
        scope = self.bindings.at.get(site, self.bindings.module)
        if "*" in scope:
            return
        known = set(scope) | builtins_names() | self.declared | self.parameters.get(site, set())
        if isinstance(site, (ast.FunctionDef, ast.AsyncFunctionDef)):
            known.update(_type_parameters(site))
        for ref, _ in _references(hint, self.bindings, site):
            name = dotted(ref).partition(".")[0]
            if not name or name in known:
                continue
            message = f"`{name}` is not defined in this file"
            alias = next(
                (key for key, paths in scope.items() if any(p.endswith("." + name) for p in paths)),
                None,
            )
            if alias:
                message += f"; it is imported as `{alias}`"
            yield message


def definitions(tree: ast.Module) -> Iterator[tuple[str, int, Function]]:
    counts: Counter[str] = Counter()
    for name, fn in functions(tree):
        counts[name] += 1
        yield name, counts[name], fn


@dataclass
class HintDelta:
    any_places: dict[int, list[str]] = field(default_factory=dict)
    new_places: list[str] = field(default_factory=list)
    new_any_places: list[str] = field(default_factory=list)
    object_returns: list[str] = field(default_factory=list)
    bare_generics: list[str] = field(default_factory=list)
    unknown: list[tuple[int, str]] = field(default_factory=list)
    any_count: int = 0

    def advice(self) -> list[str]:
        lines = []
        if self.new_any_places:
            lines.append("Any checks nothing: " + ", ".join(self.new_any_places))
        if self.object_returns:
            lines.append(
                "Returning object leaves callers unable to use the value: "
                + ", ".join(self.object_returns)
            )
        if self.bare_generics:
            lines.append("Bare generics: " + ", ".join(self.bare_generics))
        if lines:
            lines.extend(
                [
                    "Try object only for parameters passed on, stored, compared for equality "
                    "or printed; Hashable for keys and set members.",
                    "Link inputs and outputs with a TypeVar. Supply item types: "
                    "Iterable[_T], Callable[[_K], _V], Mapping[_K, _V].",
                    "Check again. Rather than returning object, keep Any if necessary. "
                    "Explain each: ANY qualified.name.place: reason.",
                ]
            )
        return lines

    def record(
        self, name: str, fn: Function, old: dict[str, ast.expr | None], hints: Hints
    ) -> None:
        places: list[str] = []
        self.any_places[fn.lineno] = places
        for place, hint in signature(fn).items():
            if hint is None:
                continue
            if hints.contains_any(hint):
                places.append(place)
                self.any_count += 1
            if old.get(place) is not None:
                continue
            key = f"{name}.{place}"
            self.new_places.append(key)
            if place in places:
                self.new_any_places.append(key)
            if place == "return" and dotted(_unquote(hint)) in {"object", "builtins.object"}:
                self.object_returns.append(key)
            if hints.bare(hint):
                self.bare_generics.append(key)


def hint_delta(base: ast.Module, head: ast.Module) -> HintDelta:
    hints = Hints(head)
    result = HintDelta()
    prior = {(name, index): signature(fn) for name, index, fn in definitions(base)}
    for name, index, fn in definitions(head):
        result.record(name, fn, prior.get((name, index), {}), hints)
    result.any_count += sum(
        hints.contains_any(n.annotation) for n in ast.walk(head) if isinstance(n, ast.AnnAssign)
    )
    for _, hint in changed_hints(base, head):
        for message in dict.fromkeys(hints.unknown(hint)):
            result.unknown.append((hint.lineno, message))
    return result


def any_count(tree: ast.Module) -> int:
    return hint_delta(ast.Module(body=[], type_ignores=[]), tree).any_count
