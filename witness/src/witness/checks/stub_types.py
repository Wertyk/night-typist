"""Resolve each side independently, then ask mypy about individual annotation types."""

from __future__ import annotations

import ast
import os
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from mypy.build import BuildSource, build
from mypy.defaults import PYTHON3_VERSION_MIN
from mypy.erasetype import erase_typevars
from mypy.lookup import lookup_fully_qualified, lookup_stdlib_typeinfo
from mypy.meet import is_overlapping_types
from mypy.nodes import Decorator, FuncDef, MypyFile, OverloadedFuncDef, TypeInfo
from mypy.options import Options
from mypy.subtypes import is_subtype
from mypy.type_visitor import TypeTranslator
from mypy.typeops import get_all_type_vars
from mypy.types import (
    AnyType,
    CallableType,
    Instance,
    TupleType,
    Type,
    TypeAliasType,
    TypeOfAny,
    TypeVarLikeType,
    TypeVarType,
    get_proper_type,
    is_named_instance,
)

Verdict = Literal["same", "wider", "narrower", "different", "gave_up", "open", "missing"]


@dataclass(frozen=True)
class _Hint:
    value: Type
    predicate: Literal["TypeGuard", "TypeIs"] | None = None

    def is_open(self) -> bool:
        resolved = get_proper_type(self.value)
        if isinstance(resolved, TypeVarLikeType):
            return not resolved.id.is_self()
        # Any aliases (including _typeshed.Incomplete) expand to special-form Any.
        return isinstance(resolved, AnyType) and (
            resolved.type_of_any == TypeOfAny.explicit or isinstance(self.value, TypeAliasType)
        )


def _return_hint(fn: FuncDef, signature: CallableType) -> _Hint:
    # Mypy exposes both narrowing predicates as bool to the caller.
    if signature.type_guard is not None:
        return _Hint(signature.type_guard, "TypeGuard")
    if signature.type_is is not None:
        return _Hint(signature.type_is, "TypeIs")
    result = signature.ret_type
    # Compare the declared async result, not the Coroutine wrapper.
    if (
        fn.is_coroutine
        and not fn.is_async_generator
        and is_named_instance(result, "typing.Coroutine")
    ):
        return _Hint(result.args[2])
    return _Hint(result)


class Program:
    """One module graph, never on sys.path or in the Witness's mypy cache."""

    def __init__(
        self, modules: dict[str, Path], roots: Sequence[Path], min_python: tuple[int, int]
    ) -> None:
        options = Options()
        options.python_version = max(min_python, PYTHON3_VERSION_MIN)
        options.python_executable = None  # no site packages
        options.incremental = False
        options.cache_dir = os.devnull
        options.preserve_asts = True
        options.mypy_path = [str(root) for root in roots[1:]]
        sources = [BuildSource(str(path), name) for name, path in modules.items()]
        # alt_lib_path also prevents an implicit search of the current directory.
        result = build(sources, options, alt_lib_path=str(roots[0]))
        self.files = result.files
        self.errors = {
            path: {(e.line, e.column) for e in errors if e.severity == "error"}
            for path, errors in result.manager.errors.error_info_map.items()
        }

    def function(self, fullname: str, occurrence: int) -> FuncDef | OverloadedFuncDef | None:
        symbol = lookup_fully_qualified(fullname, self.files)
        node = symbol.node if symbol else None
        # Mypy groups property getters and setters in an OverloadedFuncDef too.
        if isinstance(node, OverloadedFuncDef) and node.is_property:
            if occurrence > len(node.items):
                return None
            node = node.items[occurrence - 1]
        if isinstance(node, Decorator):
            return node.func
        return node if isinstance(node, (FuncDef, OverloadedFuncDef)) else None

    def annotation(self, fn: FuncDef, place: str, hint: ast.expr) -> _Hint | None:
        # Invalid annotations can be recovered as apparently concrete types (int[str] -> int).
        start = (hint.lineno, hint.col_offset)
        end = (hint.end_lineno or hint.lineno, hint.end_col_offset or hint.col_offset + 1)
        path = (
            self.files[fn.info.module_name].path
            if fn.info
            else self.files[fn.fullname.rsplit(".", 1)[0]].path
        )
        if any(start <= pos < end for pos in self.errors.get(path, set())):
            return None
        signature = fn.type
        if not isinstance(signature, CallableType):
            return None
        if place == "return":
            return _return_hint(fn, signature)
        for index, arg in enumerate(fn.arguments):
            if arg.variable.name == place:  # arg_names discards positional-only names
                return _Hint(signature.arg_types[index])
        return None


class _UncertainError(Exception):
    """No sound common type for this place."""


class _Rebind(TypeTranslator):
    """Expand aliases in their own graph, but share nominal classes by full name."""

    def __init__(self, files: dict[str, MypyFile], *, probe: bool = False) -> None:
        super().__init__()
        self.files = files
        self.probe = probe
        self.partial = False
        self.explicit_any = False

    def visit_type_var(self, t: TypeVarType, /) -> Type:
        # Self is a specific receiver subtype, not a hole or the class itself.
        if t.id.is_self():
            return t.copy_modified(upper_bound=t.upper_bound.accept(self))
        return t

    def visit_type_alias_type(self, t: TypeAliasType, /) -> Type:
        if t.is_recursive:
            raise _UncertainError
        return get_proper_type(t).accept(self)

    def visit_instance(self, t: Instance, /) -> Type:
        symbol = lookup_fully_qualified(t.type.fullname, self.files)
        if not symbol or not isinstance(symbol.node, TypeInfo):
            raise _UncertainError
        if self.probe and t.type.fullname == "builtins.object":
            return Instance(lookup_stdlib_typeinfo("builtins.list", self.files), [t])
        return Instance(symbol.node, self.translate_type_tuple(t.args))

    def visit_tuple_type(self, t: TupleType, /) -> Type:
        # The synthetic fallback of a fixed tuple contains Any, not a written type.
        fallback = t.partial_fallback
        if fallback.type.fullname != "builtins.tuple":
            return super().visit_tuple_type(t)
        info = lookup_stdlib_typeinfo("builtins.tuple", self.files)
        return t.copy_modified(
            items=self.translate_type_list(t.items), fallback=Instance(info, fallback.args)
        )

    def visit_callable_type(self, t: CallableType, /) -> Type:
        # Callable[..., T] also has synthetic Any parameters.
        args = t.arg_types if t.is_ellipsis_args else self.translate_type_list(t.arg_types)
        fallback = lookup_stdlib_typeinfo("builtins.function", self.files)
        return t.copy_modified(
            arg_types=args, ret_type=t.ret_type.accept(self), fallback=Instance(fallback, [])
        )

    def visit_any(self, t: AnyType, /) -> Type:
        # Mypy marks Any inside aliases (including Incomplete) as special form.
        # An error or a missing import is not a deliberate hole in the stub.
        if t.type_of_any not in (
            TypeOfAny.explicit,
            TypeOfAny.special_form,
            TypeOfAny.from_omitted_generics,
        ):
            raise _UncertainError
        self.partial = True
        if t.type_of_any != TypeOfAny.from_omitted_generics:
            self.explicit_any = True
        return t


def _shape(value: Type, common: _Rebind) -> tuple[Type, bool]:
    """Preserve definite structure, replacing ordinary type variables with wildcards."""
    normalized = value.accept(common)
    variables = {v.id for v in get_all_type_vars(normalized) if not v.id.is_self()}
    if variables:
        return erase_typevars(normalized, variables), True
    return normalized, common.partial


def _relation(left: Type, right: Type, files: dict[str, MypyFile]) -> Verdict:
    # Equality of expanded types is stricter than mutual assignability to protocols.
    if left == right:
        return "same"
    narrower, wider = is_subtype(left, right), is_subtype(right, left)
    if narrower and wider:
        # object implements __hash__, but not every subclass does. Try a concrete
        # counterexample, including inside covariant containers. Require mypy to
        # prove both acceptance and rejection of the probe, not just a name match.
        probe = _Rebind(files, probe=True)
        a, b = left.accept(probe), right.accept(probe)
        wider = is_subtype(a, left) and not is_subtype(a, right)
        narrower = is_subtype(b, right) and not is_subtype(b, left)
    if narrower == wider:
        return "different"
    return "narrower" if narrower else "wider"


def _judge_in_graph(ours: _Hint, theirs: _Hint, files: dict[str, MypyFile]) -> Verdict:
    source = _Rebind(files)
    left, ours_partial = _shape(ours.value, source)
    right, theirs_partial = _shape(theirs.value, _Rebind(files))
    if theirs_partial:
        # Overlap accounts for inheritance and checks concrete siblings of holes.
        return "open" if is_overlapping_types(left, right) else "different"
    if source.explicit_any:
        return "gave_up"
    if ours_partial or (ours.predicate and left != right):
        return "different"
    return _relation(left, right, files)


def judge(ours: _Hint | None, theirs: _Hint | None, source: Program, stubs: Program) -> Verdict:
    if theirs is None:
        return "different"
    if not theirs.predicate and theirs.is_open():
        return "open"
    if ours is None or ours.predicate != theirs.predicate:
        return "different"
    # A module such as pathlib may have been imported on only one side.
    for graph in (source, stubs):
        try:
            return _judge_in_graph(ours, theirs, graph.files)
        except _UncertainError:
            continue
    return "different"
