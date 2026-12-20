"""Integration tests for the tests, mypy and runtime-recorder checks."""

from __future__ import annotations

from pathlib import Path

import pytest
from conftest import make_repo, run_certify

_INIT = ""
_MOD_BASE = "def f(x):\n    return x\n"
_FUTURE = "from __future__ import annotations\n"
_MOD_HEAD = _FUTURE + "def f(x: int) -> int:\n    return x\n"


def _files(test_body: str) -> dict[str, str]:
    return {"pkg/__init__.py": _INIT, "pkg/test_mod.py": test_body}


def test_certifies_when_tests_pass_and_witnesses_the_function(tmp_path: Path) -> None:
    test_body = "from pkg.mod import f\n\ndef test_ok():\n    assert f(5) == 5\n"
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=_MOD_BASE,
        head=_MOD_HEAD,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 0, (code, cert, err)
    assert cert is not None
    assert cert["verdict"] == "certified"
    assert cert["functions"][0]["witnessed"] is True


def test_rejects_a_new_test_failure(tmp_path: Path) -> None:
    test_body = (
        "import inspect\n"
        "from pkg.mod import f\n\n"
        "def test_annotation_is_absent():\n"
        "    assert inspect.signature(f).parameters['x'].annotation is inspect.Parameter.empty\n"
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=_MOD_BASE,
        head=_MOD_HEAD,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 1, (code, cert, err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    assert any(r["code"] == "tests_failed" for r in cert["reasons"]), cert["reasons"]


def test_rejects_a_hint_contradicted_at_runtime(tmp_path: Path) -> None:
    test_body = (
        'from pkg.mod import f\n\ndef test_passes_a_string():\n    assert f("hello") == "hello"\n'
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=_MOD_BASE,
        head=_MOD_HEAD,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 1, (code, cert, err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    reason = next(r for r in cert["reasons"] if r["code"] == "hint_contradicted")
    assert "parameter x" in reason["message"]
    assert "str" in reason["message"]
    assert "int" in reason["message"]
    assert "test_passes_a_string" in reason["message"]


@pytest.mark.parametrize("async_call", [False, True])
def test_refusing_a_wrong_argument_is_not_a_contradiction(tmp_path: Path, async_call: bool) -> None:
    body = "def f(x):\n    raise ValueError(x)\n"
    call = "f('bad')"
    if async_call:
        body = (
            "import asyncio\nasync def f(x):\n    await asyncio.sleep(0)\n    raise ValueError(x)\n"
        )
        call = "asyncio.run(f('bad'))"
    test_body = (
        "import asyncio, pytest\nfrom pkg.mod import f\n\n"
        "def test_bad_argument():\n    with pytest.raises(ValueError):\n"
        f"        {call}\n"
    )
    repo, old, new = make_repo(
        tmp_path,
        base=body,
        head=_FUTURE + body.replace("f(x)", "f(x: int)"),
        base_files=_files(test_body),
    )
    code, cert, err = run_certify(
        repo, old, new, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 0, (cert, err)
    assert cert is not None
    assert cert["functions"][0]["witnessed"] is False


def test_preexisting_failure_is_not_new(tmp_path: Path) -> None:
    test_body = "def test_old():\n    assert False\n"
    repo, old, new = make_repo(
        tmp_path, base=_MOD_BASE, head=_MOD_HEAD, base_files=_files(test_body)
    )
    code, cert, err = run_certify(
        repo, old, new, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 0, (cert, err)


def test_rejects_hint_contradicted_in_recursion(tmp_path: Path) -> None:
    base = "def f(n):\n    if n == 0:\n        return 'zero'\n    return f(n - 1)\n"
    head = "def f(n: int) -> int:\n    if n == 0:\n        return 'zero'\n    return f(n - 1)\n"
    test_body = "from pkg.mod import f\n\ndef test_recursive():\n    assert f(1) == 'zero'\n"
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=base,
        head=_FUTURE + head,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, _err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 1, (code, cert, _err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    assert any(r["code"] == "hint_contradicted" for r in cert["reasons"]), cert["reasons"]


def test_rejects_hint_contradicted_in_coroutine(tmp_path: Path) -> None:
    base = "async def f(x):\n    return x\n"
    head = "async def f(x: int) -> int:\n    return x\n"
    test_body = (
        "import asyncio\nfrom pkg.mod import f\n\n"
        "def test_coroutine():\n"
        "    async def run():\n"
        "        return await f('hello')\n"
        "    assert asyncio.run(run()) == 'hello'\n"
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=base,
        head=_FUTURE + head,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, _err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 1, (code, cert, _err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    assert any(r["code"] == "hint_contradicted" for r in cert["reasons"]), cert["reasons"]


def test_interleaved_generators_attribute_the_violation(tmp_path: Path) -> None:
    base = "def gen_a(x):\n    yield x\n    yield x\n\ndef gen_b(x):\n    yield x\n    yield x\n"
    head = (
        "def gen_a(x: int):\n    yield x\n    yield x\n\n"
        "def gen_b(x: int):\n    yield x\n    yield x\n"
    )
    test_body = (
        "from pkg.mod import gen_a, gen_b\n\n"
        "def test_interleaved():\n"
        "    a = gen_a('wrong')\n"
        "    b = gen_b(1)\n"
        "    assert next(b) == 1\n"
        "    assert next(a) == 'wrong'\n"
        "    assert next(b) == 1\n"
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=base,
        head=_FUTURE + head,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, _err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 1, (code, cert, _err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    contradicted = [r for r in cert["reasons"] if r["code"] == "hint_contradicted"]
    assert contradicted, cert["reasons"]
    assert contradicted[0]["function"] == "gen_a", contradicted


def test_abandoned_generator_does_not_steal_a_later_violation(tmp_path: Path) -> None:
    base = "def abandoned(x):\n    yield x\n\ndef good(y):\n    return y\n"
    head = "def abandoned(x: int):\n    yield x\n\ndef good(y: int) -> int:\n    return y\n"
    test_body = (
        "from pkg.mod import abandoned, good\n\n"
        "def test_order():\n"
        "    g = abandoned(1)\n"
        "    assert next(g) == 1\n"
        "    assert good('wrong') == 'wrong'\n"
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=base,
        head=_FUTURE + head,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, _err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 1, (code, cert, _err)
    assert cert is not None
    assert cert["verdict"] == "rejected"
    contradicted = [r for r in cert["reasons"] if r["code"] == "hint_contradicted"]
    assert contradicted, cert["reasons"]
    assert contradicted[0]["function"] == "good", contradicted


def test_no_tests_collected_exits_two(tmp_path: Path) -> None:
    base = "def f(x):\n    return x\n"
    head = "def f(x: int) -> int:\n    return x\n"
    test_body = "x = 1\n"
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=base,
        head=_FUTURE + head,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, _err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 2, (code, cert, _err)
    assert cert is None


def test_recorder_does_not_keep_returned_frames_alive(tmp_path: Path) -> None:
    body = "class Item:\n    def __init__(self): pass\n"
    test_body = (
        "import weakref\nfrom pkg.mod import Item\n\n"
        "def test_lifetime():\n"
        "    item = Item()\n"
        "    ref = weakref.ref(item)\n"
        "    del item\n"
        "    assert ref() is None\n"
    )
    repo, old, new = make_repo(
        tmp_path,
        base=body,
        head=_FUTURE + body.replace("(self):", "(self) -> None:"),
        base_files=_files(test_body),
    )
    code, cert, err = run_certify(
        repo, old, new, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 0, (cert, err)
    assert cert is not None
    assert cert["functions"][0]["witnessed"] is True


def test_function_that_only_raises_is_not_witnessed(tmp_path: Path) -> None:
    base = "def g(x):\n    raise ValueError(x)\n"
    head = "def g(x: int) -> int:\n    raise ValueError(x)\n"
    test_body = (
        "import pytest\nfrom pkg.mod import g\n\n"
        "def test_g():\n"
        "    with pytest.raises(ValueError):\n"
        "        g(1)\n"
    )
    repo, base_sha, head_sha = make_repo(
        tmp_path,
        base=base,
        head=_FUTURE + head,
        base_files=_files(test_body),
        head_files=_files(test_body),
    )
    code, cert, _err = run_certify(
        repo, base_sha, head_sha, "pkg/mod.py", min_python="3.11", tests="pkg/test_mod.py"
    )
    assert code == 0, (code, cert, _err)
    assert cert is not None
    assert cert["verdict"] == "certified"
    assert cert["functions"][0]["qualname"] == "g"
    assert cert["functions"][0]["witnessed"] is False
