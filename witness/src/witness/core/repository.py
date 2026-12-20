"""Readers outside the edited module: decorator call chains and star imports."""

from __future__ import annotations

import ast
from collections import defaultdict
from collections.abc import Iterator
from functools import cached_property

from witness.core.annotations import Function, functions
from witness.core.bindings import INSTANCE_SUFFIX, Bindings, from_module, in_scope
from witness.core.readers import (
    ReaderFinding,
    changed_class_fields,
    changed_functions,
    changed_objects,
    read_target,
    reader,
)

_SAFE = {
    "builtins.property",
    "builtins.staticmethod",
    "builtins.classmethod",
    "abc.abstractmethod",
    "functools.cache",
    "functools.lru_cache",
    "functools.cached_property",
    "functools.wraps",
    "contextlib.contextmanager",
    "contextlib.asynccontextmanager",
    "typing.final",
    "typing.override",
    "typing.overload",
    "typing.no_type_check",
    "types.coroutine",
}


class _Repository:
    def __init__(self, modules: dict[str, ast.Module], packages: set[str]) -> None:
        self.modules = modules
        self.packages = packages
        self._bindings: dict[str, Bindings] = {}

    def package(self, module: str) -> str:
        return module if module in self.packages else module.rpartition(".")[0]

    def bindings(self, module: str) -> Bindings:
        if module not in self._bindings:
            self._bindings[module] = Bindings(self.modules[module], self.package(module))
        return self._bindings[module]

    def _definitions(self, module: str, name: str) -> Iterator[Function]:
        for qualified, node in functions(self.modules[module], nested=False):
            if qualified == name:
                yield node

    def _owner(self, module: str, path: str) -> tuple[str, str]:
        owner = path.rpartition(".")[0]
        while owner:
            if owner in self.modules:
                return owner, path.removeprefix(owner + ".")
            owner = owner.rpartition(".")[0]
        return module, path

    def safe(self, module: str, path: str, visited: set[tuple[str, str]]) -> bool:
        """Follow imports/re-exports and calls inside the repository, breaking recursion."""
        owner, name = self._owner(module, path)
        key = owner, name
        if key in visited:
            return True
        visited = visited | {key}
        defs = list(self._definitions(owner, name))
        if defs:
            return all(self._safe_body(owner, fn, visited) for fn in defs)
        aliases = self.bindings(owner).module.get(name)
        if aliases:
            return (
                all(self.safe(owner, alias, visited) for alias in aliases if alias != path)
                and path not in aliases
            )
        return path in _SAFE or f"builtins.{path}" in _SAFE

    def _local(self, module: str, path: str) -> bool:
        owner, name = self._owner(module, path)
        return name != path or any(self._definitions(owner, name))

    def _safe_body(self, module: str, fn: Function, visited: set[tuple[str, str]]) -> bool:
        bindings = self.bindings(module)
        for node in ast.walk(fn):
            if reader(node, bindings):
                return False
            if isinstance(node, ast.Call):
                reference = node.func
            elif isinstance(node, ast.Return) and isinstance(node.value, (ast.Name, ast.Attribute)):
                reference = node.value
            else:
                continue
            for path in bindings.names(reference):
                if self._local(module, path) and not self.safe(module, path, visited):
                    return False
        return True

    def decorators(self, base: ast.Module, target: str) -> Iterator[ReaderFinding]:
        bindings = self.bindings(target)
        for name, fn in changed_functions(base, self.modules[target]):
            for path in bindings.decorators(fn):
                if not self.safe(target, path, set()):
                    label = path or "dynamic expression"
                    yield ReaderFinding(
                        f"cannot rule out a signature reader in decorator `{label}`",
                        fn.lineno,
                        name,
                    )

    def consumers(self) -> dict[str, list[str]]:
        edges: dict[str, list[str]] = defaultdict(list)
        for module in self.modules:
            for source in self._stars(module):
                edges[source].append(module)
        return edges

    def _shadowed(self, module: str, origin: str, names: set[str]) -> set[str]:
        existing = _module_names(self.modules[module])
        for other in self._stars(module) - {origin}:
            if other not in self.modules:
                return names  # Unknown wildcard exports cannot be proven disjoint.
            tree = self.modules[other]
            existing.update(_exports(tree, _module_names(tree)))
        return names & existing

    def _stars(self, module: str) -> set[str]:
        return {
            from_module(node, self.package(module))
            for node in in_scope(self.modules[module])
            if isinstance(node, ast.ImportFrom) and node.names[0].name == "*"
        }

    def namespace(
        self, target: str, additions: set[str], readers: _LibraryReaders, fields: set[str]
    ) -> Iterator[ReaderFinding]:
        if not additions and not fields:
            return
        affected: set[str] = set()
        for origin, module, names in self._propagate(target, additions):
            affected.add(module)
            if module != target and (shadowed := self._shadowed(module, origin, names)):
                conflicts = ", ".join(sorted(shadowed))
                yield ReaderFinding(f"star import in `{module}` may shadow {conflicts}", None, None)
        yield from self._dynamic_findings(readers, affected, fields)

    def _dynamic_findings(
        self, readers: _LibraryReaders, affected: set[str], fields: set[str]
    ) -> Iterator[ReaderFinding]:
        for module, tree in self.modules.items():
            if module not in readers.modules and module not in affected:
                continue
            # A test may consume a wildcard without contributing calls to the library graph.
            scope = (
                readers
                if module in readers.modules
                else _LibraryReaders({module: tree}, self.packages)
            )
            for line, obj in _namespace_reads(tree, self.bindings(module)):
                if owner := scope.observed(module, obj, affected, fields):
                    yield ReaderFinding(
                        f"`{module}` looks up names dynamically and can see changes to `{owner}`",
                        line,
                        None,
                    )
                    break

    def _propagate(self, target: str, additions: set[str]) -> Iterator[tuple[str, str, set[str]]]:
        """Follow only new names that survive each wildcard import."""
        edges = self.consumers()
        seen: dict[str, set[str]] = defaultdict(set)
        queue = [(target, target, additions)]
        while queue:
            origin, module, incoming = queue.pop()
            names = incoming - seen[module]
            if not names:
                continue
            seen[module].update(names)
            yield origin, module, names
            public = _exports(self.modules[module], names)
            queue.extend((module, consumer, public) for consumer in edges[module])


def _arguments(fn: Function, call: ast.Call, bound: bool) -> Iterator[tuple[str, ast.expr]]:
    positional = [*fn.args.posonlyargs, *fn.args.args]
    if bound:
        positional = positional[1:]
    for arg, value in zip(positional, call.args, strict=False):
        yield arg.arg, value
    for keyword in call.keywords:
        if keyword.arg:
            yield keyword.arg, keyword.value


class _LibraryReaders(_Repository):
    """Trace only the object being inspected, through imports and actual arguments."""

    def __init__(self, modules: dict[str, ast.Module], packages: set[str]) -> None:
        super().__init__(modules, packages)
        self._stars_by_module = {name: self._stars(name) for name in modules}
        self._bindings = {
            name: Bindings(tree, self.package(name), module=name) for name, tree in modules.items()
        }

    def _aliases(self, owner: str, name: str) -> Iterator[str]:
        first, dot, suffix = name.partition(".")
        for origin in self.bindings(owner).module.get(first, ()):
            yield origin + dot + suffix
        for star in self._stars_by_module[owner]:
            if star in self.modules and _exports(self.modules[star], {first}):
                yield f"{star}.{name}"

    def _origins(self, paths: set[str]) -> Iterator[str]:
        pending = list(paths)
        expanded: set[tuple[str, str]] = set()
        while pending:
            path = pending.pop()
            yield path
            owner, name = self._owner("", path)
            # Break re-export cycles even when an alias appends another attribute.
            key = owner, name.partition(".")[0]
            if owner and key not in expanded:
                expanded.add(key)
                pending.extend(self._aliases(owner, name))

    def _calls(self) -> Iterator[tuple[str, ast.Call, Bindings]]:
        for module, tree in self.modules.items():
            bindings = self.bindings(module)
            for call in (n for n in ast.walk(tree) if isinstance(n, ast.Call)):
                for name in self._origins(bindings.values(call.func)):
                    yield name, call, bindings

    def _callees(self, path: str) -> Iterator[tuple[str, Function, bool]]:
        if path in self._classes:
            for method in ("__init__", "__new__"):
                name = f"{path}.{method}"
                if name in self._functions:
                    yield name, self._functions[name], True
            return
        name = path.replace(INSTANCE_SUFFIX + ".", ".")
        if fn := self._functions.get(name):
            owner, _ = self._owner("", name)
            decorators = {p.rpartition(".")[2] for p in self.bindings(owner).decorators(fn)}
            bound = "classmethod" in decorators or (
                name != path and "staticmethod" not in decorators
            )
            yield name, fn, bound

    def _defaults(self, name: str, fn: Function) -> Iterator[tuple[str, set[str]]]:
        owner, _ = self._owner("", name)
        bindings = self.bindings(owner)
        args = fn.args
        positional = [*args.posonlyargs, *args.args]
        for param, value in zip(reversed(positional), reversed(args.defaults), strict=False):
            yield param.arg, bindings.values(value, at=fn)
        for param, default in zip(args.kwonlyargs, args.kw_defaults, strict=True):
            if default is not None:
                yield param.arg, bindings.values(default, at=fn)

    def _call_arguments(self) -> Iterator[tuple[str, set[str]]]:
        for path, call, bindings in self._calls():
            for name, fn, bound in self._callees(path):
                supplied = dict(_arguments(fn, call, bound))
                for param, expr in supplied.items():
                    yield f"{name}.<arg>.{param}", bindings.values(expr)
                for param, values in self._defaults(name, fn):
                    if param not in supplied:
                        yield f"{name}.<arg>.{param}", values

    @cached_property
    def actuals(self) -> dict[str, set[str]]:
        """Index calls by qualified callee and formal, including implicit subclass hooks."""
        actuals: dict[str, set[str]] = defaultdict(set)
        for param, values in self._call_arguments():
            actuals[param].update(values)
        for child, parent in self._bases():
            hook = f"{parent}.__init_subclass__"
            if method := self._functions.get(hook):
                positional = method.args.posonlyargs or method.args.args
                if positional:
                    actuals[f"{hook}.<arg>.{positional[0].arg}"].add(child)
        return actuals

    def _bases(self) -> Iterator[tuple[str, str]]:
        for bindings in self._bindings.values():
            for child, cls in bindings.classes.items():
                for base in cls.bases:
                    for parent in self._origins(bindings.names(base, at=cls)):
                        yield child, parent

    def _reaches(self, references: set[str], changed: set[str]) -> str | None:
        pending = list(references)
        seen: set[str] = set()
        while pending:
            for path in self._origins({pending.pop()}):
                if path in changed:
                    return path
                fn, marker, member = path.partition(".<arg>.")
                arg, dot, rest = member.partition(".")
                key = fn + marker + arg
                if marker and key not in seen:
                    seen.add(key)
                    pending.extend(value + dot + rest for value in self.actuals.get(key, ()))
        return None

    @cached_property
    def _classes(self) -> set[str]:
        return {name for b in self._bindings.values() for name in b.classes}

    @cached_property
    def _functions(self) -> dict[str, Function]:
        return {path: fn for b in self._bindings.values() for path, fn in b.functions.items()}

    def _possible_module(self, path: str) -> bool:
        constructor = path.removesuffix(INSTANCE_SUFFIX)
        if constructor in self._classes or constructor.endswith(".__class__"):
            return False
        if path.replace(INSTANCE_SUFFIX + ".", ".") in self._functions or path == "<literal>":
            return False
        _, marker, param = path.partition(".<arg>.")
        return not marker or "." in param

    def observed(
        self, module: str, obj: ast.expr | None, affected: set[str], fields: set[str]
    ) -> str | None:
        """Unknowns matter locally. Outside, require a path back to a changed namespace."""
        local = module in affected
        if obj is None:
            return module if local else None
        origins = self.bindings(module).values(obj)
        if name := self._reaches(origins, affected | fields):
            return name
        if local:
            if any(map(self._possible_module, origins)):
                return module
            imported = {name for b in self._bindings.values() for name in b.imports}
            if self._reaches(origins, imported | {"<module>"}):
                return module
        return None

    def findings(self, base: ast.Module, target: str) -> Iterator[ReaderFinding]:
        changed = changed_objects(base, self.modules[target], target)
        for module, tree in self.modules.items():
            if module == target:
                continue  # Local readers are already checked by annotation_reader_findings.
            bindings = self.bindings(module)
            for node in ast.walk(tree):
                callees = (
                    self._origins(bindings.names(node.func)) if isinstance(node, ast.Call) else ()
                )
                obj = read_target(node, bindings, callees)
                if obj and (name := self._reaches(bindings.names(obj), changed)):
                    yield ReaderFinding(
                        f"`{module}` reads annotations of `{name}`", obj.lineno, None
                    )


def _module_names(tree: ast.Module) -> set[str]:
    names = set()
    for node in in_scope(tree):
        if isinstance(node, ast.Name):
            names.add(node.id)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(node.name)
        elif isinstance(node, ast.alias):
            names.add(node.asname or node.name.partition(".")[0])
    return names


def _exports(tree: ast.Module, names: set[str]) -> set[str]:
    uses = [node for node in in_scope(tree) if isinstance(node, ast.Name) and node.id == "__all__"]
    for stmt in tree.body:
        if (
            len(uses) == 1
            and isinstance(stmt, ast.Assign)
            and stmt.targets == uses
            and isinstance(stmt.value, (ast.List, ast.Tuple))
            and all(isinstance(e, ast.Constant) for e in stmt.value.elts)
        ):
            return names.intersection(
                e.value for e in stmt.value.elts if isinstance(e, ast.Constant)
            )
    return {name for name in names if not name.startswith("_")}


def _namespace_call(
    node: ast.Call, bindings: Bindings, top: bool
) -> Iterator[tuple[int, ast.expr | None]]:
    names = {path.removeprefix("builtins.") for path in bindings.names(node.func)}
    if node.args and names & {"dir", "vars"}:
        yield node.lineno, node.args[0]
    elif "globals" in names or (top and names & {"locals", "vars", "dir"}):
        yield node.lineno, None


def _namespace_reads(tree: ast.Module, bindings: Bindings) -> Iterator[tuple[int, ast.expr | None]]:
    """None denotes the current module; otherwise check the actual receiver."""
    top = set(in_scope(tree))
    # A cached property storing obj.__dict__[key] does not read the previous value.
    # Augmented assignments and dictionary accesses on the right still do.
    stores = {
        target.value
        for stmt in ast.walk(tree)
        if isinstance(stmt, ast.Assign)
        for target in stmt.targets
        if isinstance(target, ast.Subscript)
    }
    for node in ast.walk(tree):
        if not isinstance(node, ast.expr) or node in stores:
            continue
        if (
            isinstance(node, ast.Attribute)
            and node.attr == "__dict__"
            and isinstance(node.ctx, ast.Load)
        ):
            yield node.lineno, node.value
        key = bindings.module_key(node, node)
        if key and "__name__" in bindings.names(key):
            yield node.lineno, None
        if isinstance(node, ast.Call):
            yield from _namespace_call(node, bindings, node in top)


def repository_findings(
    base: ast.Module,
    target: str,
    modules: dict[str, ast.Module],
    additions: set[str],
    packages: set[str] | None = None,
    tests: set[str] | None = None,
) -> list[ReaderFinding]:
    repo = _Repository(modules, packages or set())
    library = {name: tree for name, tree in modules.items() if not tests or name not in tests}
    readers = _LibraryReaders(library, repo.packages)
    fields = {f"{target}.{name}" for name in changed_class_fields(base, modules[target])}
    return [
        *repo.decorators(base, target),
        *repo.namespace(target, additions, readers, fields),
        *readers.findings(base, target),
    ]
