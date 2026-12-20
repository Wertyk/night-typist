"""Brief 09: executable review cases and counterexamples to spelling-based fixes."""

from __future__ import annotations

import hashlib
from pathlib import Path

import pytest
from conftest import git, make_repo, run_certify

FUTURE = "from __future__ import annotations\n"
BASE = "def f(x): return x\n"
HEAD = "def f(x: int) -> int: return x\n"


def judge(
    tmp_path: Path,
    base: str,
    head: str,
    expected: int = 3,
    extra: dict[str, str] | None = None,
    reason: str | None = "runtime_reader",
) -> None:
    repo, old, new = make_repo(tmp_path, file="m.py", base=base, head=head, base_files=extra)
    code, cert, err = run_certify(repo, old, new, "m.py", min_python="3.11")
    assert code == expected, (cert, err)
    assert cert is not None
    if reason:
        assert reason in {r["code"] for r in cert["reasons"]}
    if expected == 0:
        assert cert["imported_versions"] == ["3.11", "3.12", "3.13", "3.14"]
        assert cert["file_sha256"] == hashlib.sha256(head.encode()).hexdigest()
    assert git(repo, "status", "--porcelain") == ""


@pytest.mark.parametrize(
    ("base", "head"),
    [
        (
            "x = 7\nclass C: x: int\ndef f(): return x\n",
            "x = 7\nclass C: x: int\ndef f() -> int:\n    x: int\n    return x\n",
        ),
        ("x = 7\ndef f():\n    x: int\n    return x\n", "x = 7\ndef f() -> int: return x\n"),
        ("class C:\n    x: int\n    y = 2\n", "class C:\n    y = 2\n    x: int\n"),
        ("x = [1]\n", "x = [1]\nx[0]: int\n"),
        ("def f(): pass\n", "def f():\n    box().a: int\n    pass\n"),
    ],
)
def test_bare(tmp_path: Path, base: str, head: str) -> None:
    judge(tmp_path, base, FUTURE + head, 1, reason="bare_annotation")


@pytest.mark.parametrize(
    "bound",
    [
        "memoryview[int]",
        "memoryview[bytes]",
        "list[memoryview[int]]",
        "tuple[int, memoryview[int]]",
    ],
)
def test_memory(tmp_path: Path, bound: str) -> None:
    head = FUTURE + (
        f'from typing import TypeVar\n_T = TypeVar("_T", bound={bound})\n'
        "def f(x: _T) -> _T: return x\n"
    )
    judge(tmp_path, BASE, head, 1, reason="import_failed")


@pytest.mark.parametrize(
    "site",
    [
        "def f(x: H): return x",
        "def f(x) -> H: return x",
        "a: H = 1",
        "class C:\n    if True:\n        a: H = 1",
    ],
)
def test_eager(tmp_path: Path, site: str) -> None:
    source = (
        "from typing import Annotated\ncount = 0\ndef track():\n    global count\n"
        "    count += 1\n    return count\n" + site.replace("H", "Annotated[int, track()]") + "\n"
    )
    if "def f" in site:
        judge(
            tmp_path,
            source,
            FUTURE + source.replace("]):", "]) -> int:").replace("f(x)", "f(x: int)"),
        )
    else:
        judge(tmp_path, source + BASE, FUTURE + source + HEAD)


@pytest.mark.parametrize(
    "source",
    [
        "from typing import TypedDict, NotRequired\n"
        "class Row(TypedDict):\n    a: NotRequired[int]\n",
        "import typing as t\nclass C(t.TypedDict, total=False):\n    x: t.Required[int]\n",
        "from typing import NamedTuple as NT\nclass Pair(NT):\n    x: int\n",
        "from dataclasses import dataclass as D\n@D(frozen=True)\nclass C:\n    x: int = 3\n",
    ],
)
def test_td(tmp_path: Path, source: str) -> None:
    judge(tmp_path, source + BASE, FUTURE + source + HEAD)


@pytest.mark.parametrize(
    "alias",
    [
        "from dataclasses import dataclass as dc\n@dc",
        "import dataclasses as d\n@d.dataclass()",
        "import dataclasses\ndc = dataclasses.dataclass\n@dc",
        "from dataclasses import dataclass as d\na = d\nb = a\n@b(frozen=True)",
    ],
)
def test_dc(tmp_path: Path, alias: str) -> None:
    source = alias + "\nclass C:\n    x = 1\n"
    judge(tmp_path, source, FUTURE + source.replace("x =", "x: int ="))


@pytest.mark.parametrize(
    "body",
    [
        "if True:\n        x = 1",
        "if False: pass\n    else: x = 1",
        "try: x = 1\n    except ValueError: pass",
        "for i in range(1):\n        if i == 0: x = 1",
    ],
)
def test_conditional_dc(tmp_path: Path, body: str) -> None:
    source = f"from dataclasses import dataclass\n@dataclass\nclass C:\n    {body}\n"
    judge(tmp_path, source, FUTURE + source.replace("x =", "x: int ="))


@pytest.mark.parametrize(
    "imports",
    [
        "from inspect import signature as sig, Signature",
        "import inspect as i\nsig = i.signature\nSignature = i.Signature",
        "from inspect import signature as first, Signature\nsig = first",
        "if True:\n    from inspect import Signature, signature as sig",
    ],
)
def test_sig(tmp_path: Path, imports: str) -> None:
    flag = "flag = sig(f).return_annotation is Signature.empty\n"
    judge(tmp_path, imports + "\n" + BASE + flag, FUTURE + imports + "\n" + HEAD + flag)


@pytest.mark.parametrize(
    "helper",
    [
        "from inspect import signature, Signature\ndef tag(fn):\n"
        "    if signature(fn).return_annotation is not Signature.empty: return lambda x: 0\n"
        "    return fn\n",
        "from other import read as r\ndef tag(fn): return r(fn)\n",
        "import other as o\ndef tag(fn):\n    if True: return o.read(fn)\n",
        "def tag(fn):\n    from inspect import signature as inspect_it\n"
        "    inspect_it(fn)\n    return fn\n",
    ],
)
def test_dec(tmp_path: Path, helper: str) -> None:
    dec = "from helper import tag\n@tag\n"
    other = "def read(fn): return (lambda x: 0) if fn.__annotations__ else fn\n"
    judge(tmp_path, dec + BASE, FUTURE + dec + HEAD, extra={"helper.py": helper, "other.py": other})


@pytest.mark.parametrize(
    "registration",
    [
        "render.register(handler)",
        "h = handler\nrender.register(h)",
        "reg = render.register\nreg(handler)",
        "if True:\n    render.register(handler)",
    ],
)
def test_reg(tmp_path: Path, registration: str) -> None:
    source = (
        "from functools import singledispatch\n@singledispatch\ndef render(x): return 'other'\n"
        "def handler(x: int): return 'special'\n" + registration + "\n"
    )
    judge(tmp_path, source, FUTURE + source.replace("x: int", "x: str"))


@pytest.mark.parametrize(
    "lookup",
    [
        "def f(): return globals().get('List', 1)",
        "flag = vars().get('List')",
        "if True: flag = locals().get('List')",
        "import sys\nflag = sys.modules[__name__].__dict__.get('List')",
    ],
)
def test_collide(tmp_path: Path, lookup: str) -> None:
    judge(
        tmp_path,
        lookup + "\n",
        FUTURE + "from typing import List\n" + lookup.replace("f():", "f() -> object:") + "\n",
    )


@pytest.mark.parametrize(
    "consumer",
    [
        "List = 42\nfrom m import *",
        "from m import *\nprint(globals())",
        "from m import *\nif True: print(locals())",
        "from typing import List\nfrom m import *",
    ],
)
def test_collide_star(tmp_path: Path, consumer: str) -> None:
    judge(tmp_path, BASE, FUTURE + "from typing import List\n" + HEAD, extra={"use.py": consumer})


@pytest.mark.parametrize(
    "base,head",
    [
        ('"Library."\n' + BASE, FUTURE + '"Library."\n' + HEAD),
        ('"Library."\n' + BASE, 'from typing import List\n"Library."\n' + HEAD),
        ('class C:\n    "Doc"\n    pass\n', 'class C:\n    pass\n    "Doc"\n'),
        ('def f():\n    "Doc"\n    pass\n', 'def f():\n    pass\n    "Doc"\n'),
        (BASE, HEAD + FUTURE),
    ],
)
def test_doc(tmp_path: Path, base: str, head: str) -> None:
    judge(tmp_path, base, head, 1, reason="logic_changed")


@pytest.mark.parametrize(
    "base,head",
    [
        (
            '# coding: latin-1\ndef f(): return "é"\n',
            FUTURE + '# coding: latin-1\ndef f() -> str: return "é"\n',
        ),
        (BASE, "\ufeff" + FUTURE + HEAD),
        (BASE, (FUTURE + HEAD).replace("\n", "\r\n")),
        (BASE.replace("\n", "\r\n"), FUTURE + HEAD.replace("\n", "\r\n")),
    ],
)
def test_enc(tmp_path: Path, base: str, head: str) -> None:
    judge(tmp_path, base, head, 1, reason="logic_changed")


@pytest.mark.parametrize(
    "original,extended",
    [
        ("from typing import List", "from typing import List, Optional"),
        ("from typing import List as L", "from typing import Optional, List as L"),
        ("from collections.abc import Mapping", "from collections.abc import Mapping, Iterable"),
        (
            "from typing import TYPE_CHECKING\nif TYPE_CHECKING: from typing import List",
            "from typing import TYPE_CHECKING\nif TYPE_CHECKING: from typing import List, Optional",
        ),
    ],
)
def test_append(tmp_path: Path, original: str, extended: str) -> None:
    hint = (
        HEAD.replace("int", "Optional[int]")
        if extended.endswith("List, Optional") and "if" not in extended
        else HEAD
    )
    judge(tmp_path, original + "\n" + BASE, FUTURE + extended + "\n" + hint, 0, reason=None)


@pytest.mark.parametrize(
    "source",
    [
        "from typing import TYPE_CHECKING\nTYPE_CHECKING = True\n",
        "TYPE_CHECKING = True\n",
    ],
)
def test_type_checking_must_be_the_real_binding(tmp_path: Path, source: str) -> None:
    judge(tmp_path, source, source + "if TYPE_CHECKING: import this\n", 1, reason="logic_changed")


@pytest.mark.parametrize(
    "extra",
    [
        "from typing import List as L",
        "from typing import Optional",
        "from typing import List, Optional as f",
    ],
)
def test_append_preserves_bindings(tmp_path: Path, extra: str) -> None:
    judge(
        tmp_path, "from typing import List\n" + BASE, FUTURE + extra + "\n" + HEAD, 1, reason=None
    )


def test_library_readers_not_test_readers(tmp_path: Path) -> None:
    reader = "import m\nHINTS = dict(m.f.__annotations__)\n"
    judge(tmp_path, BASE, FUTURE + HEAD, 0, {"tests/test_hints.py": reader}, None)


def test_another_module_reads_this_functions_hints(tmp_path: Path) -> None:
    reader = "import m\nHINTS = dict(m.f.__annotations__)\n"
    judge(tmp_path, BASE, FUTURE + HEAD, extra={"reader.py": reader})


def test_class_field_reader(tmp_path: Path) -> None:
    judge(
        tmp_path,
        "class C: x = 1\n",
        FUTURE + "class C: x: int = 1\n",
        extra={"lib.py": "from m import C\nprint(C.__annotations__)"},
    )


@pytest.mark.parametrize(
    "call, expected",
    [("register(Box())", 0), ("register(Box)", 0), ("register(sys.modules[__name__])", 3)],
)
def test_typevar_and_namespace_argument(tmp_path: Path, call: str, expected: int) -> None:
    source = (
        "import sys\nfrom typing import TypeVar\nfrom lib import register\n"
        "class Box:\n    def clone(self):\n        cls = type(self)\n"
        "        copy = cls.__new__(cls)\n        copy.__dict__.update(self.__dict__)\n"
        f"        return copy\n{call}\n"
    )
    head = source.replace("class Box:", "_T = TypeVar('_T', bound='Box')\nclass Box:").replace(
        "clone(self)", "clone(self: _T) -> _T"
    )
    judge(
        tmp_path,
        FUTURE + source,
        FUTURE + head,
        expected,
        {"lib.py": "def register(obj): return obj.__dict__.get('_T')\n"},
        "runtime_reader" if expected else None,
    )


def test_safe_aliases_and_consumers(tmp_path: Path) -> None:
    source = "from helper import tag as deco\n__all__ = ['f']\n@deco\n"
    extra = {
        "helper.py": "from other import same\ndef tag(fn): return same(fn)\n",
        "other.py": "def same(fn): return fn\n",
        "user.py": "List = 42\nfrom m import *\n",
    }
    head = FUTURE + "from typing import List\n" + source + HEAD
    judge(tmp_path, source + BASE, head, 0, extra, None)
