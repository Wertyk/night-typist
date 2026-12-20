"""Exercise the second opinion against Git snapshots and unpacked stub wheels."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest
from conftest import git, make_repo, run_certify

from witness.cli import main


def _stubs(tmp_path: Path, **modules: str) -> Path:
    directory = tmp_path / "answers"
    info = directory / "types_pkg-1.2.dist-info"
    info.mkdir(parents=True)
    (info / "METADATA").write_text("Metadata-Version: 2.1\nName: types-pkg\nVersion: 1.2\n")
    for module, text in modules.items():
        path = directory / "pkg-stubs" / (module + ".pyi")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
    return directory


def _args(repo: Path, base: str, head: str, stubs: Path, *options: str) -> list[str]:
    return [
        "compare",
        "--repo",
        str(repo),
        "--base",
        base,
        "--head",
        head,
        "--stubs",
        str(stubs),
        "--files",
        "**/*.py",
        *options,
    ]


def _report(args: list[str], capsys: pytest.CaptureFixture[str]) -> dict[str, Any]:
    code = main(args)
    result = capsys.readouterr()
    assert code == 0, result
    assert not result.err
    report: dict[str, Any] = json.loads(result.out)
    return report


def test_only_new_places_in_file_and_declaration_order(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    base = "class C:\n    async def z(cls, old: int, x, /, *args, y, **kw): pass\n"
    head = (
        "raise RuntimeError('never import me')\n"
        "class C:\n    @classmethod\n"
        "    async def z(cls, old: str, x: str | None, /, *args: bool, "
        "y: str, **kw: int) -> int: pass\n"
        "    def a(self, x: int): pass\n"
        "value: str = 'not a signature'\n"
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        file="src/pkg/mod.py",
        base=base,
        head=head,
        head_files={
            "src/pkg/__init__.py": "def f() -> str: ...\n",
            "other.py": "def g() -> int: ...",
        },
    )
    stubs = _stubs(
        tmp_path,
        __init__="def f() -> str: ...\n",
        mod=(
            "class C:\n    @classmethod\n"
            "    async def z(cls, old: str, x: str, /, *args: int, "
            "y: bytes, **more: int) -> int: ...\n"
            "    def a(self, x): ...\n"
        ),
    )
    args = _args(
        repo,
        base_sha,
        head_sha,
        stubs,
        "--files",
        "src/pkg/*.py",
        "--python-path",
        "src",
        "--min-python",
        "3.10",
    )
    report = _report(args, capsys)
    assert report == _report(args, capsys)
    expected = [
        ("__init__", "f", 1, "return", "str", "str", "same"),
        ("mod", "C.z", 4, "x", "str | None", "str", "wider"),
        ("mod", "C.z", 4, "args", "bool", "int", "narrower"),
        ("mod", "C.z", 4, "y", "str", "bytes", "different"),
        ("mod", "C.z", 4, "kw", "int", None, "missing"),
        ("mod", "C.z", 4, "return", "int", "int", "same"),
        ("mod", "C.a", 5, "x", "int", None, "open"),
    ]
    assert report == {
        "schema_version": 1,
        "base": base_sha,
        "head": head_sha,
        "stubs": {"package": "types-pkg", "version": "1.2"},
        "totals": {
            "same": 2,
            "wider": 1,
            "narrower": 1,
            "different": 1,
            "gave_up": 0,
            "open": 1,
            "missing": 1,
        },
        "places": [
            {
                "file": f"src/pkg/{module}.py",
                "qualname": name,
                "line": line,
                "place": place,
                "ours": ours,
                "theirs": theirs,
                "verdict": verdict,
            }
            for module, name, line, place, ours, theirs, verdict in expected
        ],
    }
    assert not git(repo, "status", "--porcelain")


def test_resolve_each_side_then_compare_in_one_class_hierarchy(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="def f(a, b, c, d, e, f, g): pass\n",
        head=(
            "from typing import TYPE_CHECKING, List as L, Union\n"
            "if TYPE_CHECKING:\n    from .model import LRI as Cache, Child, Alias\n"
            "Strings = L[str]\n"
            "def f(a: 'Strings', b: Union[bytes, str, None], c: Cache, d: Child,\n"
            "      e: list[Alias], f: list[bool], g: list[int]) -> 'Cache': ...\n"
        ),
        base_files={
            "pkg/__init__.py": "",
            "pkg/model.py": "class LRI: ...\nclass Child(LRI): ...\nAlias = int\n",
        },
    )
    stubs = _stubs(
        tmp_path,
        __init__="",
        model="class LRI: ...\nclass Child(LRI): ...\nAlias = str\n",
        mod=(
            "import typing as t\nimport pkg.model\nfrom .model import LRI, Alias\n"
            "Strings = bytes\n"
            "def f(a: list[str], b: t.Optional[str | bytes], c: pkg.model.LRI, d: LRI,\n"
            "      e: list[Alias], f: list[int], g: t.Sequence[int]) -> LRI: ...\n"
        ),
    )
    report = _report(_args(repo, base, head, stubs), capsys)
    assert [row["verdict"] for row in report["places"]] == [
        "same",
        "same",
        "same",
        "narrower",
        "different",
        "different",
        "narrower",
        "same",
    ]


def test_open_missing_and_uncertain_are_never_agreement(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="def outer(): pass\n",
        head=(
            "from typing import Any\n"
            "def f(a: int, b: str, c: int, d: Any, e: int, f: int) -> str: ...\n"
            "def pick(a: int) -> int: ...\n"
            "def outer():\n    def pick(a: str) -> str: ...\n"
            "def unknown(a: Lost, b: Any, c: list[Lost], d: int, e: int[str]) -> Any: ...\n"
        ),
        head_files={"pkg/absent.py": "def f(x: int): ...\n"},
    )
    stubs = _stubs(
        tmp_path,
        mod=(
            "from typing import Any as A, TypeVar, overload as choice\n"
            "from _typeshed import Incomplete as I\n"
            "T = TypeVar('T')\n"
            "def f(a, b: I, c: T, d: A, e: 'A', renamed: int): ...\n"
            "@choice\ndef pick(a: int) -> int: ...\n"
            "@choice\ndef pick(a: str) -> str: ...\n"
            "def unknown(a: Lost, b: int, c: list[Lost], d: Lost, e: int) -> int: ...\n"
        ),
    )
    report = _report(_args(repo, base, head, stubs), capsys)
    assert [(p["qualname"], p["place"]) for p in report["places"] if p["verdict"] == "missing"] == [
        ("f", "x"),
        ("f", "f"),
        ("outer.<locals>.pick", "a"),
        ("outer.<locals>.pick", "return"),
    ]
    assert report["totals"] == {
        "same": 0,
        "wider": 0,
        "narrower": 0,
        "different": 4,
        "gave_up": 2,
        "open": 8,
        "missing": 4,
    }
    assert [row["place"] for row in report["places"] if row["verdict"] == "gave_up"] == [
        "b",
        "return",
    ]
    assert all(
        row["qualname"] == "unknown" for row in report["places"] if row["verdict"] == "different"
    )


def test_partial_stubs_compare_only_definite_parts(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="",
        head=(
            "from typing import Any, Callable, Iterable, Iterator, TypeVar\n"
            "T = TypeVar('T')\n"
            "def stream(items: Iterable[T], each: Iterator[object]) -> Iterator[T]: ...\n"
            "def nested(ok: dict[str, list[int]], key: dict[bytes, list[int]],\n"
            "           inner: dict[str, set[int]], outer: dict, union: list[int],\n"
            "           bare: list, wrong: dict[str, int],\n"
            "           pair: tuple[int, str], fn: Callable[[int], str]): ...\n"
            "def ours(a: list[Any], b: list[T], c: list[int]): ...\n"
        ),
    )
    stubs = _stubs(
        tmp_path,
        mod=(
            "from _typeshed import Incomplete as Gap\n"
            "from typing import Any, Callable, Generator, Iterable, Iterator, TypeVar\n"
            "V = TypeVar('V')\n"
            "Partial = dict[str, list[Gap]]\n"
            "def stream(items: Iterable[V], each: Iterator[Any]) -> Generator[Gap]: ...\n"
            "def nested(ok: Partial, key: Partial, inner: Partial, outer: list[Any],\n"
            "           union: list[V] | None, bare: list[Any], wrong: list[V],\n"
            "           pair: tuple[Any, bytes],\n"
            "           fn: Callable[[Any], str]): ...\n"
            "def ours(a: list[int], b: list[int], c: list[Lost]): ...\n"
        ),
    )
    places = _report(_args(repo, base, head, stubs), capsys)["places"]
    assert {row["place"]: row["verdict"] for row in places} == {
        "items": "open",
        "each": "open",
        "return": "open",
        "ok": "open",
        "key": "different",
        "inner": "different",
        "outer": "different",
        "union": "open",
        "bare": "open",
        "wrong": "different",
        "pair": "different",
        "fn": "open",
        "a": "gave_up",
        "b": "different",
        "c": "different",
    }


def test_self_preserves_the_receiver_subtype_on_either_side(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="",
        head=(
            "from typing import Self\n"
            "class C:\n"
            "    @classmethod\n    def make(cls) -> 'C': ...\n"
            "    def copy(self) -> Self: ...\n"
            "    def other(self) -> Self: ...\n"
            "    def wrong(self) -> str: ...\n"
            "    def maybe(self) -> 'C | None': ...\n"
        ),
    )
    stubs = _stubs(
        tmp_path,
        mod=(
            "from typing_extensions import Self as Receiver\n"
            "class C:\n"
            "    @classmethod\n    def make(cls) -> Receiver: ...\n"
            "    def copy(self) -> Receiver: ...\n"
            "    def other(self) -> C: ...\n"
            "    def wrong(self) -> Receiver: ...\n"
            "    def maybe(self) -> Receiver | None: ...\n"
        ),
    )
    places = _report(_args(repo, base, head, stubs, "--min-python", "3.11"), capsys)["places"]
    assert {row["qualname"]: row["verdict"] for row in places} == {
        "C.make": "wider",
        "C.copy": "same",
        "C.other": "narrower",
        "C.wrong": "different",
        "C.maybe": "wider",
    }


def test_mutual_assignability_is_not_normalized_equality(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="def f(a, b, c): pass",
        head=(
            "from typing import Hashable, Protocol\n"
            "class A(Protocol):\n    def go(self) -> int: ...\n"
            "class B(Protocol):\n    def go(self) -> int: ...\n"
            "def f(a: object, b: Hashable, c: A) -> tuple[object, ...]: ...\n"
        ),
    )
    stubs = _stubs(
        tmp_path,
        mod=(
            "from collections.abc import Hashable\nfrom typing import Protocol\n"
            "class B(Protocol):\n    def go(self) -> int: ...\n"
            "def f(a: Hashable, b: object, c: B) -> tuple[Hashable, ...]: ...\n"
        ),
    )
    report = _report(_args(repo, base, head, stubs), capsys)
    assert [row["verdict"] for row in report["places"] if row["qualname"] == "f"] == [
        "wider",
        "narrower",
        "different",
        "wider",
    ]


def test_concrete_tuple_and_callable_syntax_and_unknown_components(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="",
        head=(
            "from typing import Callable, Any\n"
            "def f(a: tuple[int, str], b: Callable[[int], str], c: Callable[..., int], "
            "d: list[Any], e: object) -> tuple[str, int]: ...\n"
        ),
    )
    stubs = _stubs(
        tmp_path,
        mod=(
            "from typing import Tuple, Any\nfrom collections.abc import Callable\n"
            "from pathlib import Path\n"
            "def f(a: Tuple[int, str], b: Callable[[int], str], c: Callable[..., int], "
            "d: list[Any], e: Path) -> tuple[str, object]: ...\n"
        ),
    )
    report = _report(_args(repo, base, head, stubs), capsys)
    assert [row["verdict"] for row in report["places"]] == [
        "same",
        "same",
        "same",
        "open",
        "wider",
        "narrower",
    ]


def test_property_accessors_are_distinct_places_not_overloads(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    base = (
        "class C:\n    @property\n    def x(self): ...\n"
        "    @x.setter\n    def x(self, value): ...\n"
    )
    head = base.replace("x(self):", "x(self) -> int:").replace("value):", "value: int) -> None:")
    repo, before, after = make_repo(tmp_path, base=base, head=head)
    stubs = _stubs(tmp_path, mod=head.replace("value: int", "value: int | None"))
    report = _report(_args(repo, before, after, stubs), capsys)
    assert [(row["line"], row["place"], row["verdict"]) for row in report["places"]] == [
        (3, "return", "same"),
        (5, "value", "narrower"),
        (5, "return", "same"),
    ]


def test_stub_version_branch_and_recursive_alias(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(tmp_path, base="", head="def f(a: int) -> int: ...")
    stubs = _stubs(
        tmp_path,
        mod=(
            "import sys\nTree = int | list['Tree']\n"
            "if sys.version_info >= (3, 11):\n    def f(a: int) -> Tree: ...\n"
            "else:\n    def f(a: str) -> Tree: ...\n"
        ),
    )
    report = _report(_args(repo, base, head, stubs, "--min-python", "3.11"), capsys)
    assert [row["verdict"] for row in report["places"]] == ["same", "different"]


def test_narrowing_returns_are_not_erased_to_bool(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path,
        base="",
        head=(
            "from typing import TypeGuard\n"
            "def a(x: object) -> TypeGuard[str]: ...\n"
            "def b(x: object) -> bool: ...\n"
            "def c(x: object) -> TypeGuard[int]: ...\n"
        ),
    )
    stubs = _stubs(
        tmp_path,
        mod=(
            "from typing_extensions import TypeGuard as Guard, TypeIs\n"
            "def a(x: object) -> Guard[str]: ...\n"
            "def b(x: object) -> Guard[str]: ...\n"
            "def c(x: object) -> TypeIs[int]: ...\n"
        ),
    )
    report = _report(_args(repo, base, head, stubs, "--min-python", "3.11"), capsys)
    assert [row["verdict"] for row in report["places"] if row["place"] == "return"] == [
        "same",
        "different",
        "different",
    ]


def test_compare_resolves_revisions_and_reports_full_commit_ids(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(tmp_path, base="def f(): ...", head="def f() -> int: ...")
    stubs = _stubs(tmp_path, mod="def f() -> int: ...")
    report = _report(_args(repo, "HEAD~1", "HEAD", stubs), capsys)
    assert (report["base"], report["head"]) == (base, head)
    assert report["totals"]["same"] == 1
    git(repo, "tag", "-a", "reviewed", "-m", "reviewed")
    assert _report(_args(repo, base[:8], "reviewed", stubs), capsys) == report
    assert _report(_args(repo, "main^", head[:8], stubs), capsys) == report
    assert _report(_args(repo, ":/^base", ":/^head", stubs), capsys) == report


def test_no_new_hints_returns_zero_counts(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    repo, base, head = make_repo(
        tmp_path, base="def f(x: int) -> int: ...", head="def f(x: str): ..."
    )
    report = _report(_args(repo, base, head, _stubs(tmp_path, mod="")), capsys)
    assert report["places"] == []
    assert sum(report["totals"].values()) == 0


@pytest.mark.parametrize(
    "problem",
    [
        "head",
        "base",
        "tree",
        "bad_head",
        "option",
        "dirty",
        "glob",
        "empty",
        "root",
        "syntax",
        "metadata",
        "ambiguous",
        "stubs",
        "duplicate",
        "link",
        "stub_link",
        "source_link",
    ],
)
def test_bad_inputs_fail_without_a_report(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], problem: str
) -> None:
    repo, base, head = make_repo(tmp_path, base="", head="def f(x: str, /): ...")
    stubs = _stubs(tmp_path, mod="def f(x: int, /): ...")
    args = _args(repo, base, head, stubs, "--min-python", "3.8")
    match problem:
        case "head":
            args[args.index("--head") + 1] = base
        case "base":
            args[args.index("--base") + 1] = "bad-base"
        case "tree":
            args[args.index("--base") + 1] = "HEAD^{tree}"
        case "bad_head":
            args[args.index("--head") + 1] = "bad-head"
        case "option":
            args[args.index("--base") + 1] = "-1"
        case "dirty":
            (repo / "dirty").touch()
        case "glob":
            args[args.index("--files") + 1] = "../*.py"
        case "empty":
            args[args.index("--files") + 1] = "nothing/*.py"
        case "root":
            args.extend(["--python-path", ".."])
        case "syntax":
            args[-1] = "3.7"
        case "metadata":
            (stubs / "types_pkg-1.2.dist-info/METADATA").write_text("Name: types-pkg\n")
        case "ambiguous":
            (stubs / "other.dist-info").mkdir()
            (stubs / "other.dist-info/METADATA").write_text("Name: other\nVersion: 1.0\n")
        case "stubs":
            (stubs / "pkg-stubs/mod.pyi").unlink()
        case "duplicate":
            (stubs / "pkg").mkdir()
            (stubs / "pkg/mod.pyi").touch()
        case "link":
            metadata = stubs / "types_pkg-1.2.dist-info/METADATA"
            metadata.symlink_to(metadata.rename(tmp_path / "other-metadata"))
        case "stub_link":
            stub = stubs / "pkg-stubs/mod.pyi"
            stub.symlink_to(stub.rename(tmp_path / "outside.pyi"))
        case "source_link":
            source = repo / "pkg/mod.py"
            source.symlink_to(source.rename(tmp_path / "outside.py"))
            git(repo, "add", "pkg/mod.py")
            git(repo, "commit", "-qm", "link")
            args[args.index("--head") + 1] = "HEAD"
    assert main(args) == 2
    captured = capsys.readouterr()
    assert not captured.out
    assert captured.err


def test_certify_does_not_read_or_use_the_answer_directory(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    source = "from .helper import number\ndef f(): return number()\n"
    repo, base, head = make_repo(
        tmp_path,
        base=source,
        head="from __future__ import annotations\n" + source.replace("f()", "f() -> int"),
        base_files={"pkg/__init__.py": "", "pkg/helper.py": "def number() -> int: return 1\n"},
    )
    stubs = _stubs(
        tmp_path, __init__="", mod="def f() -> str: ...", helper="def number() -> str: ..."
    )
    (stubs / "pkg-stubs").rename(stubs / "pkg")

    def search_paths() -> tuple[tuple[str, ...], str | None, str | None]:
        return tuple(sys.path), os.getenv("MYPYPATH"), os.getenv("PYTHONPATH")

    before = search_paths()
    assert _report(_args(repo, base, head, stubs), capsys)["totals"]["different"] == 1
    assert search_paths() == before
    # A leaked stub root would also make the real mypy subprocess reject this change.
    original = Path.open

    def guard(path: Path, *args: Any, **kwargs: Any) -> Any:
        assert not path.is_relative_to(stubs), path
        return original(path, *args, **kwargs)

    monkeypatch.setattr(Path, "open", guard)
    code, certificate, err = run_certify(repo, base, head, "pkg/mod.py")
    assert code == 0, (certificate, err)
