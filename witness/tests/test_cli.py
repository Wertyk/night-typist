"""End-to-end tests driving ``witness certify`` against tiny git repositories."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from conftest import git, make_repo, run_certify

_FUTURE = "from __future__ import annotations\n"


def _certified(
    repo: Path,
    base: str,
    head: str,
    *,
    min_python: str | None = "3.11",
    tests: str | None = None,
) -> dict[str, Any]:
    code, cert, err = run_certify(
        repo, base, head, "pkg/mod.py", min_python=min_python, tests=tests
    )
    assert code == 0, (code, cert, err)
    assert cert is not None
    assert cert["verdict"] == "certified"
    return cert


def _rejected(
    repo: Path,
    base: str,
    head: str,
    reason: str,
    *,
    min_python: str | None = "3.7",
    tests: str | None = None,
) -> None:
    code, cert, err = run_certify(
        repo, base, head, "pkg/mod.py", min_python=min_python, tests=tests
    )
    assert code == 1, (code, cert, err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    assert any(r["code"] == reason for r in cert["reasons"]), cert["reasons"]


# --- Scope ---------------------------------------------------------------


def test_certifies_a_pure_annotation_change(tmp_path: Path) -> None:
    base = "def add(a, b):\n    return a + b\n"
    head = _FUTURE + "def add(a: int, b: int) -> int:\n    return a + b\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    cert = _certified(repo, base_sha, head_sha)
    assert cert["functions"][0]["qualname"] == "add"
    assert cert["functions"][0]["annotated"] is True


def test_rejects_when_diff_touches_another_file(tmp_path: Path) -> None:
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head="def f() -> int:\n    return 1\n",
        head_files={"other.py": "x = 1\n"},
    )
    _rejected(repo, base_sha, head_sha, "scope")


def test_rejects_a_new_file(tmp_path: Path) -> None:
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        file="pkg/mod.py",
        base="",
        head="def f():\n    return 1\n",
    )
    code, cert, _err = run_certify(repo, base_sha, head_sha, "pkg/mod.py")
    assert code == 1
    assert cert is not None
    assert cert["verdict"] == "rejected"


def test_rejects_a_target_missing_on_one_side_as_scope(tmp_path: Path) -> None:
    repo, _, previous = make_repo(tmp_path, base="", head="def f(): pass\n")
    git(repo, "rm", "pkg/mod.py")
    git(repo, "commit", "-qm", "delete")
    deleted = git(repo, "rev-parse", "HEAD").strip()
    _rejected(repo, previous, deleted, "scope")
    (repo / "pkg").mkdir(exist_ok=True)
    (repo / "pkg/mod.py").write_text("def f() -> None: pass\n")
    git(repo, "add", "pkg/mod.py")
    git(repo, "commit", "-qm", "add")
    _rejected(repo, deleted, git(repo, "rev-parse", "HEAD").strip(), "scope")


def test_rejects_a_mode_change(tmp_path: Path) -> None:
    repo, base_sha, _ = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head="def f() -> int:\n    return 1\n",
    )
    target = repo / "pkg/mod.py"
    target.chmod(0o755)
    git(repo, "add", "pkg/mod.py")
    git(repo, "commit", "-q", "-m", "mode")
    head_sha = git(repo, "rev-parse", "HEAD").strip()
    _rejected(repo, base_sha, head_sha, "scope")


# --- Same program --------------------------------------------------------


def test_rejects_changed_body(tmp_path: Path) -> None:
    base = "def add(a, b):\n    return a + b\n"
    head = "def add(a: int, b: int) -> int:\n    return a * b\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


def test_rejects_changed_default_value(tmp_path: Path) -> None:
    base = "def f(x=1):\n    return x\n"
    head = "def f(x: int = 2) -> int:\n    return x\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


def test_rejects_changed_docstring(tmp_path: Path) -> None:
    base = 'def f():\n    """old"""\n    return 1\n'
    head = 'def f() -> int:\n    """new"""\n    return 1\n'
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


def test_rejects_reordered_functions(tmp_path: Path) -> None:
    base = "def f():\n    return 1\n\ndef g():\n    return 2\n"
    head = "def g():\n    return 2\n\ndef f():\n    return 1\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


def test_rejects_added_bare_annotation(tmp_path: Path) -> None:
    base = "def f():\n    return 1\n"
    head = "def f() -> int:\n    return 1\n\nx: int\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "bare_annotation")


def test_rejects_added_name_that_collides_with_base(tmp_path: Path) -> None:
    base = "List = [1]\ndef f():\n    return List\n"
    head = "from typing import List\n\ndef f() -> int:\n    return 1\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "name_collision")


def test_rejects_unavailable_import(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = "from typing import Literal\n\ndef f(x: Literal['a']) -> None:\n    return None\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "unavailable_import")


def test_rejects_annotation_that_shadows_a_builtin(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = "from typing import Any as dict\n\ndef f(x: dict):\n    return x\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "name_collision")


def test_certifies_typevar_addition(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = _FUTURE + (
        'from typing import TypeVar\n\n_T = TypeVar("_T")\n\n\ndef f(x: _T) -> _T:\n    return x\n'
    )
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


def test_certifies_type_checking_block(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = (
        "from typing import TYPE_CHECKING\n\n"
        "if TYPE_CHECKING:\n"
        "    from typing import List\n\n\n"
        "def f(x):\n"
        "    return x\n"
    )
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


def test_rejects_type_checking_block_with_non_import(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = (
        "from typing import TYPE_CHECKING\n\n"
        "if TYPE_CHECKING:\n"
        "    x = 1\n\n\n"
        "def f(x):\n"
        "    return x\n"
    )
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


# --- Comments ------------------------------------------------------------


def test_rejects_changed_comment(tmp_path: Path) -> None:
    base = "def f():  # one\n    return 1\n"
    head = "def f() -> int:  # two\n    return 1\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "comment_changed")


# --- Syntax --------------------------------------------------------------


def test_rejects_syntax_error_in_new_file(tmp_path: Path) -> None:
    base = "def f():\n    return 1\n"
    head = "def f(:\n    return 1\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "syntax_error")


# --- Runtime readers: needs_human ---------------------------------------


def test_needs_human_for_annotation_reader(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n\nprint(f.__annotations__)\n"
    head = _FUTURE + "def f(x: int) -> int:\n    return x\n\nprint(f.__annotations__)\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    code, cert, _err = run_certify(repo, base_sha, head_sha, "pkg/mod.py")
    assert code == 3
    assert cert is not None
    assert cert["verdict"] == "needs_human"


def test_needs_human_for_exec_with_future_import(tmp_path: Path) -> None:
    base = "def f():\n    exec('x = 1')\n"
    head = "from __future__ import annotations\n\ndef f():\n    exec('x = 1')\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    code, cert, _err = run_certify(repo, base_sha, head_sha, "pkg/mod.py")
    assert code == 3
    assert cert is not None
    assert cert["verdict"] == "needs_human"


# --- Parameter and function shapes --------------------------------------


def test_certifies_async_function(tmp_path: Path) -> None:
    base = "async def f(x):\n    return x\n"
    head = _FUTURE + "async def f(x: int) -> int:\n    return x\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


def test_certifies_decorated_function(tmp_path: Path) -> None:
    base = "def deco(fn):\n    return fn\n\n@deco\ndef f(x):\n    return x\n"
    head = _FUTURE + "def deco(fn):\n    return fn\n\n@deco\ndef f(x: int) -> int:\n    return x\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


def test_certifies_nested_function(tmp_path: Path) -> None:
    base = "def outer():\n    def inner(x):\n        return x\n    return inner\n"
    head = (
        _FUTURE
        + "def outer():\n    def inner(x: int) -> int:\n        return x\n    return inner\n"
    )
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


def test_certifies_class_body_method(tmp_path: Path) -> None:
    base = "class C:\n    def m(self, x):\n        return x\n"
    head = _FUTURE + "class C:\n    def m(self, x: int) -> int:\n        return x\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


def test_certifies_positional_and_keyword_only(tmp_path: Path) -> None:
    base = "def f(a, /, b, *, c):\n    return a + b + c\n"
    head = _FUTURE + "def f(a: int, /, b: int, *, c: int) -> int:\n    return a + b + c\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha, min_python="3.11")


def test_certifies_star_args_and_kwargs(tmp_path: Path) -> None:
    base = "def f(*args, **kwargs):\n    return args\n"
    head = _FUTURE + "def f(*args: int, **kwargs: str):\n    return args\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _certified(repo, base_sha, head_sha)


# --- mypy ----------------------------------------------------------------


def test_rejects_new_mypy_error(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = _FUTURE + "def f(x: int) -> str:\n    return x\n"
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "mypy_error", min_python="3.11")


# --- Checkout validation -------------------------------------------------


def test_exits_two_for_wrong_head(tmp_path: Path) -> None:
    repo, base_sha, _head_sha = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head="def f() -> int:\n    return 1\n",
    )
    code, cert, _err = run_certify(repo, base_sha, "deadbeef", "pkg/mod.py")
    assert code == 2
    assert cert is None


def test_exits_two_for_dirty_checkout(tmp_path: Path) -> None:
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head="def f() -> int:\n    return 1\n",
    )
    (repo / "pkg/mod.py").write_text("def f() -> int:\n    return 2\n", encoding="utf-8")
    code, cert, _err = run_certify(repo, base_sha, head_sha, "pkg/mod.py")
    assert code == 2
    assert cert is None


def test_nonexistent_target_is_not_a_deletion(tmp_path: Path) -> None:
    repo, base, head = make_repo(tmp_path, base="", head="x = 1\n")
    code, cert, err = run_certify(repo, base, head, "typo.py")
    assert code == 2, (cert, err)
    assert cert is None
    assert "--file" in err


def test_exits_two_when_tests_path_is_missing(tmp_path: Path) -> None:
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head=_FUTURE + "def f() -> int:\n    return 1\n",
    )
    code, cert, _err = run_certify(repo, base_sha, head_sha, "pkg/mod.py", tests="does_not_exist")
    assert code == 2
    assert cert is None


def test_type_checking_else_is_rejected(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = (
        "from typing import TYPE_CHECKING\n\n"
        "if TYPE_CHECKING:\n"
        "    from typing import List\n"
        "else:\n"
        "    math.pi = 3\n\n\n"
        "def f(x):\n"
        "    return x\n"
    )
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


def test_type_checking_elif_is_rejected(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = (
        "from typing import TYPE_CHECKING\n\n"
        "if TYPE_CHECKING:\n"
        "    from typing import List\n"
        "elif OTHER:\n"
        "    x = 1\n\n\n"
        "def f(x):\n"
        "    return x\n"
    )
    repo, base_sha, head_sha = make_repo(tmp_path, base=base, head=head)
    _rejected(repo, base_sha, head_sha, "logic_changed")


# --- The repository must stay untouched -----------------------------------


def _assert_repo_clean(repo: Path) -> None:
    status = git(repo, "status", "--porcelain")
    assert status.strip() == "", f"repository was left dirty: {status!r}"
    assert list(repo.rglob("__pycache__")) == []


def test_leaves_repo_clean_after_certifying(tmp_path: Path) -> None:
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base="def f():\n    return 1\n",
        head=_FUTURE + "def f() -> int:\n    return 1\n",
    )
    _certified(repo, base_sha, head_sha)
    _assert_repo_clean(repo)


def test_leaves_repo_clean_after_rejection(tmp_path: Path) -> None:
    test_body = 'from pkg.mod import f\n\ndef test_bad():\n    assert f("hello") == "hello"\n'
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base="def f(x):\n    return x\n",
        head=_FUTURE + "def f(x: int) -> int:\n    return x\n",
        base_files={"pkg/__init__.py": "", "pkg/test_mod.py": test_body},
        head_files={"pkg/__init__.py": "", "pkg/test_mod.py": test_body},
    )
    code, cert, _err = run_certify(repo, base_sha, head_sha, "pkg/mod.py", tests="pkg/test_mod.py")
    assert code == 1, (code, cert, _err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    _assert_repo_clean(repo)
