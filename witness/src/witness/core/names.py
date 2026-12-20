"""Name analysis for allowed additions. Pure: AST only."""

from __future__ import annotations

import ast
import builtins

# Names introduced in ``typing`` after 3.7. A name absent from the map is assumed to have
# existed since at least 3.7; the default ``--min-python`` is 3.7.
_TYPING_INTRODUCED: dict[str, tuple[int, int]] = {
    "SupportsIndex": (3, 8),
    "final": (3, 8),
    "get_args": (3, 8),
    "get_origin": (3, 8),
    "runtime_checkable": (3, 8),
    "Literal": (3, 8),
    "Final": (3, 8),
    "Protocol": (3, 8),
    "TypedDict": (3, 8),
    "Annotated": (3, 9),
    "TypeGuard": (3, 10),
    "ParamSpec": (3, 10),
    "ParamSpecArgs": (3, 10),
    "ParamSpecKwargs": (3, 10),
    "is_typeddict": (3, 10),
    "Concatenate": (3, 10),
    "TypeAlias": (3, 10),
    "Never": (3, 11),
    "Self": (3, 11),
    "TypeVarTuple": (3, 11),
    "Unpack": (3, 11),
    "Required": (3, 11),
    "NotRequired": (3, 11),
    "LiteralString": (3, 11),
    "assert_type": (3, 11),
    "assert_never": (3, 11),
    "dataclass_transform": (3, 11),
    "get_overloads": (3, 11),
    "clear_overloads": (3, 11),
    "reveal_type": (3, 11),
    "override": (3, 12),
    "TypeAliasType": (3, 12),
    "NoDefault": (3, 13),
    "get_protocol_members": (3, 13),
    "is_protocol": (3, 13),
    "evaluate_forward_ref": (3, 14),
    "TypeIs": (3, 13),
    "ReadOnly": (3, 13),
}

_COLLECTIONS_INTRODUCED: dict[str, tuple[int, int]] = {
    "Collection": (3, 6),
    "Reversible": (3, 6),
    "Buffer": (3, 12),
}


def builtins_names() -> frozenset[str]:
    return frozenset(dir(builtins))


def all_names(tree: ast.Module) -> set[str]:
    """Every identifier bound or used anywhere in the file, at any scope."""

    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Name):
            names.add(node.id)
        elif isinstance(node, ast.arg):
            names.add(node.arg)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(node.name)
        elif isinstance(node, ast.alias):
            names.add(node.asname or node.name.split(".")[0])
        elif isinstance(node, ast.keyword) and node.arg is not None:
            names.add(node.arg)
        elif isinstance(node, (ast.ExceptHandler, ast.MatchAs, ast.MatchStar)) and node.name:
            names.add(node.name)
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            names.update(node.names)
    return names


def typing_name_available(module: str, name: str, min_python: tuple[int, int]) -> bool:
    """Whether ``name`` exists in ``typing`` or ``collections.abc`` at ``min_python``."""

    table = _TYPING_INTRODUCED if module == "typing" else _COLLECTIONS_INTRODUCED
    introduced = table.get(name)
    if introduced is None:
        return True
    return min_python >= introduced


def _import_from_names(node: ast.ImportFrom) -> list[str]:
    names: list[str] = []
    for alias in node.names:
        names.append(alias.asname or alias.name)
    return names


def added_names(node: ast.stmt) -> list[str]:
    """Names a module-level allowed addition binds."""

    if isinstance(node, ast.ImportFrom):
        return _import_from_names(node)
    if isinstance(node, ast.Import):
        names: list[str] = []
        for alias in node.names:
            names.append(alias.asname or alias.name.split(".")[0])
        return names
    if isinstance(node, ast.Assign) and len(node.targets) == 1:
        target = node.targets[0]
        if isinstance(target, ast.Name):
            return [target.id]
    if isinstance(node, ast.If):
        # TYPE_CHECKING block: collect names from its import statements.
        names = []
        for stmt in node.body:
            names.extend(added_names(stmt))
        return names
    return []


def is_future_annotations(node: ast.stmt) -> bool:
    return (
        isinstance(node, ast.ImportFrom)
        and node.level == 0
        and node.module == "__future__"
        and any(alias.name == "annotations" for alias in node.names)
    )


def _is_typing_import(node: ast.stmt) -> bool:
    return (
        isinstance(node, ast.ImportFrom)
        and node.level == 0
        and node.module in ("typing", "collections.abc")
    )


def _is_type_checking_block(node: ast.stmt) -> bool:
    if not isinstance(node, ast.If):
        return False
    if node.orelse:
        # An ``else`` or ``elif`` branch runs at runtime and changes the program.
        return False
    if not isinstance(node.test, ast.Name) or node.test.id != "TYPE_CHECKING":
        return False
    return all(isinstance(stmt, (ast.Import, ast.ImportFrom)) for stmt in node.body)


def _is_typevar_assignment(node: ast.stmt) -> bool:
    if not isinstance(node, ast.Assign) or len(node.targets) != 1:
        return False
    target = node.targets[0]
    if not isinstance(target, ast.Name):
        return False
    if not isinstance(node.value, ast.Call):
        return False
    if not isinstance(node.value.func, ast.Name) or node.value.func.id != "TypeVar":
        return False
    if not target.id.startswith("_"):
        return False
    if not node.value.args or not isinstance(node.value.args[0], ast.Constant):
        return False
    name_arg = node.value.args[0].value
    return isinstance(name_arg, str) and name_arg == target.id


def _module_binding(alias: ast.alias) -> tuple[str, str]:
    """`import a.b` binds a; `import a.b as c` binds c to a.b."""

    if alias.asname:
        return alias.asname, alias.name
    root = alias.name.partition(".")[0]
    return root, root


def import_bindings(tree: ast.Module) -> dict[str, str]:
    """Resolve module-level aliases used by eager TypeVar arguments."""

    bindings = {}
    for stmt in tree.body:
        if isinstance(stmt, ast.ImportFrom) and not stmt.level:
            for alias in stmt.names:
                bindings[alias.asname or alias.name] = f"{stmt.module}.{alias.name}"
        elif isinstance(stmt, ast.Import):
            bindings.update(_module_binding(alias) for alias in stmt.names)
    return bindings


def _qualified_name(expr: ast.expr, bindings: dict[str, str]) -> str:
    root, dot, rest = ast.unparse(expr).partition(".")
    return bindings.get(root, root) + dot + rest


def _eager_reference_supported(name: str, minimum: tuple[int, int]) -> bool:
    module, _, attr = name.rpartition(".")
    if module in ("typing", "collections.abc"):
        return typing_name_available(module, attr, minimum)
    if module in ("", "builtins") and attr in ("ExceptionGroup", "BaseExceptionGroup"):
        return minimum >= (3, 11)
    return True


def _pep585_generic(name: str) -> bool:
    return name in {"list", "dict", "tuple", "set", "frozenset", "type"} or name.startswith(
        ("collections.", "builtins.", "re.", "contextlib.", "os.PathLike")
    )


def _typevar_supported(
    node: ast.Assign, minimum: tuple[int, int], bindings: dict[str, str]
) -> bool:
    """A future import never postpones evaluation of TypeVar arguments."""

    assert isinstance(node.value, ast.Call)
    required = {"default": (3, 13), "infer_variance": (3, 12)}
    if any(minimum < required.get(kw.arg or "", minimum) for kw in node.value.keywords):
        return False
    for expr in ast.walk(node.value):
        if isinstance(expr, (ast.Name, ast.Attribute)):
            if not _eager_reference_supported(_qualified_name(expr, bindings), minimum):
                return False
        elif (
            isinstance(expr, ast.BinOp) and isinstance(expr.op, ast.BitOr) and minimum < (3, 10)
        ) or (
            isinstance(expr, ast.Subscript)
            and minimum < (3, 9)
            and _pep585_generic(_qualified_name(expr.value, bindings))
        ):
            return False
    return True


def _imports_available(node: ast.ImportFrom, minimum: tuple[int, int]) -> bool:
    assert node.module is not None
    module = node.module
    return all(typing_name_available(module, alias.name, minimum) for alias in node.names)


def simple_hint(hint: ast.expr) -> bool:
    """The expression subset allowed to be evaluated or postponed without a review."""
    safe = (
        ast.Name,
        ast.Load,
        ast.Attribute,
        ast.Subscript,
        ast.Constant,
        ast.Tuple,
        ast.BinOp,
        ast.BitOr,
    )
    return all(isinstance(n, safe) for n in ast.walk(hint))


def _typevar_error(
    node: ast.Assign, minimum: tuple[int, int], bindings: dict[str, str]
) -> str | None:
    assert isinstance(node.value, ast.Call)
    if any(k.arg is None for k in node.value.keywords):
        return "logic_changed"
    args = [*node.value.args, *(k.value for k in node.value.keywords)]
    if not all(map(simple_hint, args)):
        return "logic_changed"
    if not _typevar_supported(node, minimum, bindings):
        return "unavailable_import"
    return None


def classify_addition(
    node: ast.stmt,
    base_names: set[str],
    min_python: tuple[int, int],
    *,
    bindings: dict[str, str] | None = None,
) -> str | None:
    """Return a reason code for a disallowed addition, or ``None`` when it is allowed.

    Allowed additions, all at module level:
      - ``from __future__ import annotations``
      - ``from typing import ...`` / ``from collections.abc import ...`` (names that
        exist at ``min_python``)
      - one ``if TYPE_CHECKING:`` block holding only imports
      - ``_Name = TypeVar("_Name", ...)`` (private, matching name on both sides)

    Anything else is ``logic_changed``. An added name that collides with the base file or
    a builtin is ``name_collision``; a name newer than ``min_python`` is
    ``unavailable_import``.
    """

    if any(isinstance(item, ast.alias) and item.name == "*" for item in ast.walk(node)):
        return "logic_changed"
    if is_future_annotations(node):
        assert isinstance(node, ast.ImportFrom)
        if len(node.names) != 1 or node.names[0].asname:
            return "logic_changed"
        return _collision(node, base_names)
    if _is_typing_import(node):
        assert isinstance(node, ast.ImportFrom)
        if not _imports_available(node, min_python):
            return "unavailable_import"
        return _collision(node, base_names)
    if isinstance(node, ast.Import) and all(
        a.name in ("typing", "collections.abc") for a in node.names
    ):
        return _collision(node, base_names)
    if _is_type_checking_block(node):
        return _collision(node, base_names)
    if _is_typevar_assignment(node):
        assert isinstance(node, ast.Assign)
        return _typevar_error(node, min_python, bindings or {}) or _collision(node, base_names)
    return "logic_changed"


def genuine_typing_binding(tree: ast.Module, name: str, line: int) -> bool:
    """A guard or factory must be imported before use and must not be rebound."""
    imports = [
        n
        for n in tree.body
        if isinstance(n, ast.ImportFrom)
        and n.lineno < line
        and not n.level
        and n.module == "typing"
        and any(a.name == name and not a.asname for a in n.names)
    ]
    if not imports:
        return False
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id == name and not isinstance(node.ctx, ast.Load):
            return False
        if (
            isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef))
            and node.name == name
        ):
            return False
        if (
            isinstance(node, ast.alias)
            and (node.asname or node.name) == name
            and node not in imports[-1].names
        ):
            return False
    return True


def _collision(node: ast.stmt, base_names: set[str]) -> str | None:
    for name in added_names(node):
        if name in base_names:
            return "name_collision"
        if name in builtins_names():
            return "name_collision"
    return None
