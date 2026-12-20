"""Name analysis for allowed additions. Pure: AST only."""

from __future__ import annotations

import ast
import builtins

# Names introduced in ``typing`` after 3.7. A name absent from the map is assumed to have
# existed since at least 3.7; the default ``--min-python`` is 3.7.
_TYPING_INTRODUCED: dict[str, tuple[int, int]] = {
    "Literal": (3, 8),
    "Final": (3, 8),
    "Protocol": (3, 8),
    "TypedDict": (3, 8),
    "Annotated": (3, 9),
    "TypeGuard": (3, 10),
    "ParamSpec": (3, 10),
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
    "override": (3, 12),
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
            names.add(node.asname or node.name)
        elif isinstance(node, ast.keyword) and node.arg is not None:
            names.add(node.arg)
        elif isinstance(node, ast.ExceptHandler) and node.name is not None:
            names.add(node.name)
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


def _is_future_annotations(node: ast.stmt) -> bool:
    return (
        isinstance(node, ast.ImportFrom)
        and node.module == "__future__"
        and any(alias.name == "annotations" for alias in node.names)
    )


def _is_typing_import(node: ast.stmt) -> bool:
    return isinstance(node, ast.ImportFrom) and node.module in ("typing", "collections.abc")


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


def classify_addition(
    node: ast.stmt, base_names: set[str], min_python: tuple[int, int]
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

    if _is_future_annotations(node):
        return _collision(node, base_names)
    if _is_typing_import(node):
        assert isinstance(node, ast.ImportFrom)
        module = node.module or ""
        for alias in node.names:
            original = alias.name
            if not typing_name_available(module, original, min_python):
                return "unavailable_import"
        return _collision(node, base_names)
    if _is_type_checking_block(node):
        return _collision(node, base_names)
    if _is_typevar_assignment(node):
        return _collision(node, base_names)
    return "logic_changed"


def _collision(node: ast.stmt, base_names: set[str]) -> str | None:
    for name in added_names(node):
        if name in base_names:
            return "name_collision"
        if name in builtins_names():
            return "name_collision"
    return None
