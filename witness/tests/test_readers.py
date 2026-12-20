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
    "source",
    [
        "class other: pass\ndir(other)",
        "def f(): return dir()",
        "import sys\nx = sys.modules['other']",
    ],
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

    tree = ast.parse(f"import settings\ndef cache(obj, key): {body}\ncache(settings, 'key')")
    assert bool(repository_findings(tree, "m", {"m": tree}, {"List"})) == reads


@pytest.mark.parametrize("lookup", ["x.__dict__", "vars(x)", "dir(x)"])
@pytest.mark.parametrize(
    "setup, reads",
    [
        ("class Box: pass\nx = Box()", False),
        ("x = None", False),
        ("x = {}", False),
        ("x = lambda: None", False),
        ("class Box:\n    def f(self): pass\nx = Box().f", False),
        ("class Box: pass\nx = Box", False),
        ("def f(): pass\nx = f", False),
        ("import settings as x", True),
        ("import sys as s\nx = s.modules[key]", True),
        ("from importlib import import_module as load\nx = load('m')", True),
        ("x = __import__('m')", True),
        ("x = resolve()", True),
        ("class Box: pass\nx = Box()\nif flag: import config as x", True),
        ("", True),
    ],
)
def test_namespace_receiver(setup: str, lookup: str, reads: bool) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse(f"{setup}\n{lookup}")
    assert bool(repository_findings(tree, "m", {"m": tree}, {"_T"})) == reads


@pytest.mark.parametrize(
    "body",
    [
        "def save(self): return self.__dict__",
        "def method(self): return self.method.__dict__",
        "@classmethod\n    def make(cls): return vars(cls())",
        "@classmethod\n    def build(cls): return cls.__new__(cls).__dict__",
        "def names(self): return vars(self), dir(self)",
        "def restore(self, state): self.__dict__.update(state)",
        "def clone(self):\n        cls = type(self)\n        copy = cls.__new__(cls)\n"
        "        copy.__dict__.update(self.__dict__)",
        "@classmethod\n    def names(cls): return vars(cls), cls.__dict__",
        "def nested(self):\n        def inner(): pass\n        return inner.__dict__",
    ],
)
def test_instance_and_class_do_not_gain_module_bindings(body: str) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse(f"class Box:\n    {body}")
    assert not repository_findings(tree, "m", {"m": tree}, {"_T"})


@pytest.mark.parametrize(
    "lookup, reads",
    [
        ("Box.__dict__", True),
        ("vars(Box)", True),
        ("dir(Box)", True),
        ("alias = Box\nvars(alias)", True),
        ("Other.__dict__", False),
        ("vars(Box())", False),
    ],
)
def test_only_the_observed_class_acquires_fields(lookup: str, reads: bool) -> None:
    from witness.core.repository import repository_findings

    source = f"class Box: x = 1\nclass Other: pass\n{lookup}"
    head = ast.parse(source.replace("x =", "x: int ="))
    assert bool(repository_findings(ast.parse(source), "m", {"m": head}, set())) == reads


@pytest.mark.parametrize("lookup", ["vars(cls)", "cls.__dict__", "dir(cls)"])
def test_classmethod_sees_fields_not_method_hints(lookup: str) -> None:
    from witness.core.repository import repository_findings

    source = f"class C:\n    x = 1\n    @classmethod\n    def fields(cls): return {lookup}"
    annotations = ast.parse(source.replace("x =", "x: int ="))
    method = ast.parse(source.replace("fields(cls)", "fields(cls) -> object"))
    assert repository_findings(ast.parse(source), "m", {"m": annotations}, set())
    assert not repository_findings(ast.parse(source), "m", {"m": method}, {"_T"})


@pytest.mark.parametrize("lookup", ["value.__dict__", "vars(value)", "dir(value)"])
@pytest.mark.parametrize(
    "call, reads",
    [
        ("", False),
        ("import m\nrun(m)", True),
        ("import m\nrun(m.Box())", False),
        ("import m\nrun(m.Box)", False),
        ("import other\nrun(other)", False),
        ("import sys\nrun(sys.modules['m'])", True),
        ("from importlib import import_module\nrun(import_module('m'))", True),
    ],
)
def test_repository_module_argument(lookup: str, call: str, reads: bool) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse("class Box: pass")
    modules = {
        "m": tree,
        "observer": ast.parse(f"def register(self):\n    value = self\n    return {lookup}"),
        "client": ast.parse(
            "from observer import register as watch\ndef run(obj): watch(self=obj)\n" + call
        ),
    }
    assert bool(repository_findings(tree, "m", modules, {"_T"})) == reads


@pytest.mark.parametrize(
    "setup",
    [
        "import types as actual",
        "import sys as s\nactual = s.modules[key]",
        "from importlib import import_module as load\nactual = load(name)",
        "actual = __import__(name)",
    ],
)
def test_module_passed_to_local_reader_from_another_file(setup: str) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse("def register(obj): return vars(obj)")
    caller = ast.parse(f"import m\n{setup}\nm.register(actual)")
    assert repository_findings(tree, "m", {"m": tree, "caller": caller}, {"_T"})


@pytest.mark.parametrize(
    "use",
    [
        "Registry(mod)",
        "Registry().add(mod)",
        "instance = Registry()\ninstance.add(mod)",
        "Registry.add(Registry(), mod)",
        "Registry.collect(mod)",
    ],
)
@pytest.mark.parametrize("actual, reads", [("sys.modules[key]", True), ("Box()", False)])
def test_module_argument_in_methods(use: str, actual: str, reads: bool) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse(
        "import sys\nclass Box: pass\nclass Registry:\n"
        "    def __init__(self, value=None):\n        if value: self.names = vars(value)\n"
        "    def add(self, value): return value.__dict__\n"
        "    @classmethod\n    def collect(cls, value): return dir(value)\n"
        f"mod = {actual}\n{use}"
    )
    assert bool(repository_findings(tree, "m", {"m": tree}, {"_T"})) == reads


@pytest.mark.parametrize("receiver", ["type(self)", "self.__class__"])
def test_instance_can_inspect_its_class(receiver: str) -> None:
    from witness.core.repository import repository_findings

    source = f"class C:\n    x = 1\n    def fields(self): return vars({receiver})"
    base = ast.parse(source)
    head = ast.parse(source.replace("x =", "x: int ="))
    assert not repository_findings(base, "m", {"m": base}, {"_T"})
    assert repository_findings(base, "m", {"m": head}, set())


@pytest.mark.parametrize("new", ["x: int = 1", "x = 1; y = 2"])
def test_qualified_local_class_namespace(new: str) -> None:
    from witness.core.repository import repository_findings

    source = "def outer():\n    class C: x = 1\n    return vars(C)\nclass C: z = 2"
    base = ast.parse(source)
    head = ast.parse(source.replace("x = 1", new))
    unrelated = ast.parse(source.replace("z = 2", "z: int = 2"))
    assert repository_findings(base, "m", {"m": head}, set())
    assert not repository_findings(base, "m", {"m": unrelated}, set())


@pytest.mark.parametrize("params", ["cls", "cls, /"])
def test_init_subclass_reads_the_new_subclass_namespace(params: str) -> None:
    from witness.core.repository import repository_findings

    source = "from lib import Base\nclass C(Base): x = 1\nclass D: y = 2"
    lib = ast.parse(f"class Base:\n    def __init_subclass__({params}): return vars(cls)")
    for key, reads in [("x", True), ("y", False)]:
        tree = ast.parse(source.replace(f"{key} =", f"{key}: int ="))
        modules = {"m": tree, "lib": lib}
        assert bool(repository_findings(ast.parse(source), "m", modules, set())) == reads


@pytest.mark.parametrize("default", ["mod", "sys.modules[name]"])
def test_register_default_can_be_a_module(default: str) -> None:
    from witness.core.repository import repository_findings

    tree = ast.parse(
        f"import mod, sys\ndef register(*, value={default}): return vars(value)\nregister()"
    )
    assert repository_findings(tree, "m", {"m": tree}, {"_T"})


@pytest.mark.parametrize("test_module", [False, True])
def test_instance_read_in_star_consumer(test_module: bool) -> None:
    from witness.core.repository import repository_findings

    modules = {
        "m": ast.parse("from typing import TypeVar"),
        "use": ast.parse("from m import *\nclass C:\n    def save(self): return self.__dict__"),
    }
    tests = {"use"} if test_module else set()
    assert not repository_findings(ast.parse(""), "m", modules, {"TypeVar"}, tests=tests)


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
