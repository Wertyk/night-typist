"""Scope, re-exports, and deciding which decorators and namespace readers matter."""

import ast

import pytest

from witness.core.readers import (
    annotation_reader_findings,
    dynamic_exec_findings,
    runtime_class_findings,
    singledispatch_findings,
)


@pytest.mark.parametrize(
    "source",
    [
        "from typing import get_type_hints as hints\nhints(f)",
        "from inspect import get_annotations as ga\ndef use(): return ga(f)",
        "import inspect as i\ndef use():\n    alias = i.getfullargspec\n    return alias(f)",
        "def use(): return getattr(f, '__annotations__')",
    ],
)
def test_aliased_reader(source: str) -> None:
    assert annotation_reader_findings(ast.parse(source))


def test_exec_alias() -> None:
    assert dynamic_exec_findings(ast.parse("from builtins import eval as e\ne('x')"))


@pytest.mark.parametrize(
    "header",
    [
        "from attrs import frozen as F\n@F\nclass C:",
        "import attr as a\n@a.s()\nclass C:",
        "import typing as t\nT = t.NamedTuple\nclass C(T):",
        "from pydantic import BaseModel as B\nclass C(B):",
    ],
)
def test_runtime_class_aliases_in_different_scopes(header: str) -> None:
    before = "class C: pass\n" + header + "\n    if True: x = 1"
    assert runtime_class_findings(ast.parse(before), ast.parse(before.replace("x =", "x: int =")))


@pytest.mark.parametrize("hint", ["list[str] | None", "a.b.C", "tuple[int, str]", "'forward'"])
def test_ordinary_existing_hints_are_safe(hint: str) -> None:
    from witness.core.readers import postponement_findings

    assert not postponement_findings(ast.parse(f"def f(x: {hint}):\n    y: call() = 1"))


def test_registration_of_repeated_handler_name() -> None:
    source = "def handler(x): pass\ndef handler(x: int): pass\nx.register(handler)"
    assert singledispatch_findings(ast.parse(source), ast.parse(source.replace("int", "str")))


def test_plain_register_method_does_not_dispatch() -> None:
    source = (
        "class Box:\n    def register(self, fn): self.fn = fn\n"
        "box = Box()\ndef handler(x): return x\nbox.register(handler)"
    )
    after = source.replace("handler(x)", "handler(x: int)")
    assert not singledispatch_findings(ast.parse(source), ast.parse(after))


def test_not_a_dispatcher() -> None:
    source = "import atexit\ndef end(): pass\natexit.register(end)"
    assert not singledispatch_findings(
        ast.parse(source), ast.parse(source.replace("():", "() -> None:"))
    )


@pytest.mark.parametrize(
    "decorator,unsafe",
    [
        ("@lru_cache()", False),
        ("@external", True),
        ("@safe", False),
        ("@unsafe", True),
        ("@dynamic()", True),
        ("@other.bad", True),
    ],
)
def test_decorator_graph(decorator: str, unsafe: bool) -> None:
    from witness.core.repository import repository_findings

    base = (
        "from functools import lru_cache\nfrom unknown import external\n"
        "from .tags import safe, unsafe\nfrom . import other\n" + decorator + "\ndef f(x): return x"
    )
    old = ast.parse(base)
    head = ast.parse(base.replace("f(x)", "f(x: int)"))
    modules = {
        "pkg.m": head,
        "pkg.tags": ast.parse(
            "from .other import bad as b\ndef safe(fn): return fn\ndef unsafe(fn): return b(fn)"
        ),
        "pkg.other": ast.parse("from inspect import signature as s\ndef bad(fn): return s(fn)"),
    }
    assert bool(repository_findings(old, "pkg.m", modules, set())) == unsafe


@pytest.mark.parametrize(
    "use",
    [
        "from .m import *\nprint(globals())",
        "List = 2\nfrom .relay import *",
        "from .m import *\nobj.__dict__.get('List')",
    ],
)
def test_relative_star_consumers(use: str) -> None:
    from witness.core.repository import repository_findings

    modules = {
        "pkg.m": ast.parse("from typing import List"),
        "pkg.use": ast.parse(use),
        "pkg.relay": ast.parse("from .m import *"),
    }
    assert repository_findings(ast.parse(""), "pkg.m", modules, {"List"})


@pytest.mark.parametrize(
    "source",
    [
        "from .m import *\ndef f(List): return List",
        "from .m import *\ndef f(): return locals()",
        "from .m import *\ndef f(): return vars()",
    ],
)
def test_function_locals_do_not_see_new_star_bindings(source: str) -> None:
    from witness.core.repository import repository_findings

    modules = {"pkg.m": ast.parse("from typing import List"), "pkg.use": ast.parse(source)}
    assert not repository_findings(ast.parse(""), "pkg.m", modules, {"List"})


def test_star_also_checks_other_wildcard_imports() -> None:
    from witness.core.repository import repository_findings

    modules = {
        "m": ast.parse("from typing import List"),
        "other": ast.parse("List = 3"),
        "use": ast.parse("from other import *\nfrom m import *"),
    }
    assert repository_findings(ast.parse(""), "m", modules, {"List"})


def test_decorator_factory_returns_a_repository_reader() -> None:
    from witness.core.repository import repository_findings

    base = "from tags import tag\n@tag()\ndef f(x): pass"
    tags = "def wrap(fn):\n    print(fn.__annotations__)\n    return fn\ndef tag(): return wrap"
    modules = {"m": ast.parse(base.replace("f(x)", "f(x: int)")), "tags": ast.parse(tags)}
    assert repository_findings(ast.parse(base), "m", modules, set())


def test_decorator_that_calls_a_repository_method() -> None:
    from witness.core.repository import repository_findings

    base = "from tags import tag\n@tag\ndef f(x): pass"
    tags = (
        "class Inspector:\n    @staticmethod\n    def read(fn): return fn.__annotations__\n"
        "def tag(fn):\n    Inspector.read(fn)\n    return fn"
    )
    modules = {"m": ast.parse(base.replace("f(x)", "f(x: int)")), "tags": ast.parse(tags)}
    assert repository_findings(ast.parse(base), "m", modules, set())


@pytest.mark.parametrize(
    "expr",
    [
        "[n for n in dir() if not n.startswith('_')]",
        "inspect.getmembers(sys.modules[__name__])",
        "vars(sys.modules.get(__name__))",
        "inspect.getmembers(lib.import_module(__name__))",
        "dir(__import__(__name__))",
        "vars(mods[name])",
    ],
)
def test_dynamic_module_surface(expr: str) -> None:
    from witness.core.repository import repository_findings

    source = (
        "import inspect, sys, importlib as lib\nfrom sys import modules as mods\n"
        f"name = __name__\n__all__ = {expr}"
    )
    tree = ast.parse(source)
    assert repository_findings(tree, "m", {"m": tree}, {"List"})
    assert not repository_findings(tree, "m", {"m": tree}, set())


@pytest.mark.parametrize(
    "source", ["dir(other)", "def f(): return dir()", "import sys\nx = sys.modules['other']"]
)
def test_only_module_dir_can_see_new_names(source: str) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse(source)
    assert not repository_findings(tree, "m", {"m": tree}, {"List"})


@pytest.mark.parametrize(
    "source",
    [
        "import pkg.m as demo\nvalue = demo.f.__annotations__",
        "from .m import f as g\nfrom typing import get_type_hints as read\nread(g)",
        "from . import m\nimport inspect as i\nalias = m.f\ni.signature(alias)",
        "from .m import f\ngetattr(f, '__annotations__')",
        "from pkg import exported\nfrom inspect import get_annotations\nget_annotations(exported)",
        "from .m import *\nprint(f.__annotations__)",
        "from .m import C\nprint(C.__annotations__)",
        "from pkg.m import C as A\nprint(A.method.__annotations__)",
        "from pkg import m\nprint(m.__annotations__)",
        "from .m import f\nfrom .reader import read\nread(1, f)",
        "from .m import f\nimport pkg.reader as r\nr.read(1, obj=f)",
        "from .m import f\nfrom .reader import wrap\nwrap(f)",
        "from .m import f\ndef local(obj): return obj.__annotations__\nlocal(f)",
    ],
)
def test_library_reader_follows_the_changed_object(source: str) -> None:
    assert _library_finding(source)


@pytest.mark.parametrize(
    "source",
    [
        "from .m import g\nprint(g.__annotations__)",
        "from .m import f\nfrom .other import g\nprint(g.__annotations__)",
        "from .m import f\nfrom .reader import read\nread(f, other)",
        "from .m import g\nfrom .reader import read\nread(0, g)",
        "from .m import f\nfrom .other import read\nread(1, f)",
        "from .m import f\ndef local(obj): return obj.__annotations__",
        "class C: pass\nprint(C.__annotations__)",
        "import unrelated as m\nprint(m.f.__annotations__)",
    ],
)
def test_unrelated_reader_is_not_a_reason(source: str) -> None:
    assert not _library_finding(source)


def _library_finding(source: str) -> bool:
    from witness.core.repository import repository_findings

    base = "def f(x): pass\ndef g(x): pass\nclass C:\n    x = 1\n    def method(self): pass"
    head = (
        base.replace("f(x)", "f(x: int)")
        .replace("x =", "x: int =")
        .replace("self):", "self) -> None:")
    )
    modules = {
        "pkg.m": ast.parse(head),
        "pkg": ast.parse("from .m import f as exported"),
        "pkg.client": ast.parse(source),
        "pkg.reader": ast.parse(
            "from inspect import signature as sig\n"
            "def read(label, obj): return sig(obj)\n"
            "def wrap(x): return read(0, x)"
        ),
    }
    return bool(repository_findings(ast.parse(base), "pkg.m", modules, set(), {"pkg"}))


@pytest.mark.parametrize(
    "body, reads",
    [
        ("value = obj.__dict__[key] = compute(obj)", False),
        ("obj.__dict__[key] += 1", True),
        ("obj.__dict__[key] = obj.__dict__.get(key)", True),
        ("return obj.__dict__[key]", True),
    ],
)
def test_instance_cache_write_is_not_a_namespace_read(body: str, reads: bool) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse(f"def cache(obj, key): {body}")
    assert bool(repository_findings(tree, "m", {"m": tree}, {"List"})) == reads


def test_parameter_reader_called_from_the_edited_module() -> None:
    from witness.core.repository import repository_findings

    base = "from lib import inspect_it\ndef f(x): return x\ninspect_it(f)"
    modules = {
        "demo": ast.parse(base.replace("f(x)", "f(x: int)")),
        "lib": ast.parse("def inspect_it(obj):\n    alias = obj\n    return alias.__annotations__"),
    }
    assert repository_findings(ast.parse(base), "demo", modules, set())


def test_library_reader_tracks_parameter_members_and_reexported_signatures() -> None:
    assert _library_finding(
        "from .m import C\ndef read(cls): return cls.method.__annotations__\nread(C)"
    )
    assert _library_finding("from .m import f\nfrom .reader import sig\nsig(f)")


def test_postponement_alone_changes_an_existing_class_field() -> None:
    from witness.core.repository import repository_findings

    base = "class C: x: int = 0"
    modules = {
        "demo": ast.parse("from __future__ import annotations\n" + base),
        "lib": ast.parse("import demo as d\nprint(d.C.__annotations__)"),
    }
    assert repository_findings(ast.parse(base), "demo", modules, set())


def test_reexported_safe_decorator() -> None:
    from witness.core.repository import repository_findings

    base = "from package import tag\n@tag\ndef f(x): pass"
    modules = {
        "m": ast.parse(base.replace("f(x)", "f(x: int)")),
        "package": ast.parse("from .helper import tag"),
        "package.helper": ast.parse("def tag(fn): return fn"),
    }
    assert not repository_findings(ast.parse(base), "m", modules, set(), {"package"})
