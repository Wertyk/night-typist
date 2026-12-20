"""Tests for the pure core functions: parsing, stripping, comparing, names, readers."""

from __future__ import annotations

import ast
from typing import cast

import pytest

from witness.certificate import (
    REQUIRED_CHECKS,
    Check,
    CheckStatus,
    Reason,
    decide_verdict,
)
from witness.core import (
    all_names,
    annotation_reader_findings,
    any_count,
    ast_sha256,
    bare_annotations,
    classify_addition,
    comment_list,
    compare,
    dynamic_exec_findings,
    function_summaries,
    parse_source,
    runtime_class_findings,
    singledispatch_findings,
    strip_annotations,
    typing_name_available,
)


def test_comment_list_collects_every_comment_in_order() -> None:
    source = "a = 1  # one\n# two\nb = 2  # noqa\n"
    assert comment_list(source) == ["# one", "# two", "# noqa"]


def test_comment_list_ignores_strings_that_look_like_comments() -> None:
    source = 'x = "# not a comment"\n'
    assert comment_list(source) == []


def test_parse_source_respects_feature_version() -> None:
    with pytest.raises(SyntaxError):
        parse_source("x: int = 1\n", (3, 5))
    tree = parse_source("x: int = 1\n", (3, 7))
    assert isinstance(tree, ast.Module)


def test_strip_annotations_removes_parameter_and_return() -> None:
    tree = parse_source("def f(a: int, *args: str, **kw: bytes) -> float:\n    return 1\n", (3, 7))
    stripped = strip_annotations(tree)
    fn = stripped.body[0]
    assert isinstance(fn, ast.FunctionDef)
    assert all(a.annotation is None for a in fn.args.args)
    assert fn.returns is None


def test_strip_annotations_turns_annassign_with_value_into_assign() -> None:
    tree = parse_source("x: int = 5\n", (3, 7))
    stripped = strip_annotations(tree)
    assert isinstance(stripped.body[0], ast.Assign)


def test_strip_annotations_preserves_bare_declaration_at_its_site() -> None:
    tree = parse_source("x: int\n", (3, 7))
    stripped = strip_annotations(tree)
    assert ast.compare(stripped, tree)
    assert ast_sha256(tree) != ast_sha256(ast.parse(""))


def test_ast_sha256_ignores_annotations_and_positions() -> None:
    base = parse_source("def f(a):\n    return a\n", (3, 7))
    head = parse_source("def f(a: int) -> int:\n    return a\n", (3, 7))
    assert ast_sha256(base) == ast_sha256(head)


def test_bare_annotations_maps_names_to_lines() -> None:
    tree = parse_source("x: int\ny = 1\nz: str\n", (3, 7))
    assert bare_annotations(tree) == {"x": 1, "z": 3}


def test_compare_reports_same_for_identical_trees() -> None:
    base = parse_source("def f():\n    return 1\n", (3, 7))
    head = parse_source("def f():\n    return 1\n", (3, 7))
    assert compare(strip_annotations(base), strip_annotations(head)).same


def test_compare_detects_an_addition() -> None:
    base = parse_source("def f():\n    return 1\n", (3, 7))
    head = parse_source("from typing import List\n\ndef f():\n    return 1\n", (3, 7))
    result = compare(strip_annotations(base), strip_annotations(head))
    assert not result.same
    assert len(result.additions) == 1
    assert not result.removals
    assert not result.replacements


def test_compare_detects_a_removal() -> None:
    base = parse_source("def f():\n    return 1\ndef g():\n    return 2\n", (3, 7))
    head = parse_source("def f():\n    return 1\n", (3, 7))
    result = compare(strip_annotations(base), strip_annotations(head))
    assert len(result.removals) == 1


def test_compare_detects_a_replacement() -> None:
    base = parse_source("def f():\n    return 1\n", (3, 7))
    head = parse_source("def f():\n    return 2\n", (3, 7))
    result = compare(strip_annotations(base), strip_annotations(head))
    assert len(result.replacements) == 1


def test_compare_reports_first_function_and_line() -> None:
    base = parse_source("def f():\n    return 1\n", (3, 7))
    head = parse_source("def f():\n    return 2\n", (3, 7))
    result = compare(strip_annotations(base), strip_annotations(head))
    assert result.first_function == "f"
    assert result.first_line == 1


def test_all_names_collects_bound_and_used_identifiers() -> None:
    tree = parse_source(
        "import os\nfrom typing import List\n\ndef f(x, *, y=1):\n    z = x + y\n    return z\n",
        (3, 7),
    )
    names = all_names(tree)
    for expected in ("os", "List", "f", "x", "y", "z"):
        assert expected in names


def test_typing_name_available_respects_min_python() -> None:
    assert typing_name_available("typing", "List", (3, 7))
    assert not typing_name_available("typing", "Literal", (3, 7))
    assert typing_name_available("typing", "Literal", (3, 8))
    assert not typing_name_available("typing", "Self", (3, 10))
    assert typing_name_available("collections.abc", "Buffer", (3, 12))
    assert not typing_name_available("collections.abc", "Buffer", (3, 11))


def _addition(source: str) -> ast.stmt:
    tree = parse_source(source, (3, 7))
    return tree.body[0]


def test_classify_future_import_is_allowed() -> None:
    node = _addition("from __future__ import annotations\n")
    assert classify_addition(node, set(), (3, 7)) is None


def test_classify_typing_import_is_allowed() -> None:
    node = _addition("from typing import List, Dict\n")
    assert classify_addition(node, set(), (3, 7)) is None


def test_classify_unavailable_import_is_rejected() -> None:
    node = _addition("from typing import Literal\n")
    assert classify_addition(node, set(), (3, 7)) == "unavailable_import"


def test_classify_name_collision_with_base() -> None:
    node = _addition("from typing import List\n")
    assert classify_addition(node, {"List"}, (3, 7)) == "name_collision"


def test_classify_name_collision_with_builtin() -> None:
    node = _addition("from typing import Any as dict\n")
    assert classify_addition(node, set(), (3, 7)) == "name_collision"


def test_classify_typevar_assignment_is_allowed() -> None:
    node = _addition('_T = TypeVar("_T")\n')
    assert classify_addition(node, set(), (3, 7)) is None


def test_classify_public_typevar_is_rejected() -> None:
    node = _addition('T = TypeVar("T")\n')
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_type_checking_block_with_non_import_is_rejected() -> None:
    node = _addition("if TYPE_CHECKING:\n    x = 1\n")
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_type_checking_block_imports_allowed() -> None:
    node = _addition("if TYPE_CHECKING:\n    from typing import List\n")
    assert classify_addition(node, set(), (3, 7)) is None


def test_classify_type_checking_else_is_rejected() -> None:
    node = _addition("if TYPE_CHECKING:\n    from typing import List\nelse:\n    math.pi = 3\n")
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_type_checking_elif_is_rejected() -> None:
    node = _addition("if TYPE_CHECKING:\n    from typing import List\nelif OTHER:\n    x = 1\n")
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_type_checking_non_name_test_is_rejected() -> None:
    node = _addition("if True:\n    from typing import List\n")
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_all_names_collects_keyword_arg_and_except_name() -> None:
    tree = parse_source(
        "def f(**kw):\n    try:\n        pass\n    except Exception as exc:\n"
        "        return kw['x'], exc\n",
        (3, 7),
    )
    names = all_names(tree)
    assert "kw" in names
    assert "exc" in names


def test_classify_type_checking_block_with_plain_import() -> None:
    node = _addition("if TYPE_CHECKING:\n    import foo.bar\n")
    assert classify_addition(node, set(), (3, 7)) is None


def test_classify_type_checking_block_import_collision() -> None:
    node = _addition("if TYPE_CHECKING:\n    import os\n")
    assert classify_addition(node, {"os"}, (3, 7)) == "name_collision"


def test_classify_typevar_non_name_target_is_rejected() -> None:
    node = _addition('_T.x = TypeVar("_T")\n')
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_typevar_non_call_value_is_rejected() -> None:
    node = _addition("_T = 5\n")
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_typevar_non_typevar_call_is_rejected() -> None:
    node = _addition('_T = foo("_T")\n')
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_classify_typevar_missing_name_arg_is_rejected() -> None:
    node = _addition("_T = TypeVar()\n")
    assert classify_addition(node, set(), (3, 7)) == "logic_changed"


def test_function_summaries_report_annotation_coverage() -> None:
    tree = parse_source(
        "def f(a, b: int) -> int:\n    return a\n\n"
        "class C:\n    def m(self, x: int) -> str:\n        return ''\n",
        (3, 7),
    )
    summaries = function_summaries(tree)
    assert summaries[0].qualname == "f"
    assert not summaries[0].annotated  # a is unannotated
    assert summaries[1].qualname == "C.m"
    assert summaries[1].annotated  # self skipped, x and return annotated


def test_function_summaries_include_nested_and_locals() -> None:
    tree = parse_source("def f():\n    def g() -> None:\n        pass\n    return g\n", (3, 7))
    summaries = function_summaries(tree)
    assert [s.qualname for s in summaries] == ["f", "f.<locals>.g"]


def test_any_count_counts_explicit_any() -> None:
    tree = parse_source("def f(a: Any) -> Any:\n    return a\nx: Any = 1\n", (3, 7))
    assert any_count(tree) == 3


def test_annotation_reader_findings_flags_get_type_hints() -> None:
    tree = parse_source("import typing\nx = typing.get_type_hints(f)\n", (3, 7))
    findings = annotation_reader_findings(tree)
    assert len(findings) == 1
    assert "get_type_hints" in findings[0].message


def test_annotation_reader_findings_flags_name_use() -> None:
    tree = parse_source("x = __annotations__\n", (3, 7))
    findings = annotation_reader_findings(tree)
    assert len(findings) == 1


def test_dynamic_exec_findings_flags_exec_eval_compile() -> None:
    tree = parse_source("exec('x = 1')\neval('1')\ncompile('1', '', 'exec')\n", (3, 7))
    findings = dynamic_exec_findings(tree)
    assert len(findings) == 3


def test_runtime_class_findings_flags_changed_dataclass() -> None:
    base = parse_source(
        "from dataclasses import dataclass\n@dataclass\nclass C:\n    x: int\n", (3, 7)
    )
    head = parse_source(
        "from dataclasses import dataclass\n@dataclass\nclass C:\n    x: str\n", (3, 7)
    )
    findings = runtime_class_findings(base, head)
    assert len(findings) == 1
    assert findings[0].function == "C"


def test_runtime_class_findings_ignores_unchanged_dataclass() -> None:
    tree = parse_source(
        "from dataclasses import dataclass\n@dataclass\nclass C:\n    x: int\n", (3, 7)
    )
    assert runtime_class_findings(tree, tree) == []


def test_singledispatch_findings_flags_changed_signature() -> None:
    base = parse_source(
        "from functools import singledispatch\n@singledispatch\ndef f(x):\n    return x\n",
        (3, 7),
    )
    head = parse_source(
        "from functools import singledispatch\n"
        "@singledispatch\n"
        "def f(x: int) -> int:\n    return x\n",
        (3, 7),
    )
    findings = singledispatch_findings(base, head)
    assert len(findings) == 1


def test_dynamic_exec_findings_expr_name_handles_chained_attributes() -> None:
    tree = parse_source("a.b.c()\n", (3, 7))
    assert dynamic_exec_findings(tree) == []


def test_dynamic_exec_findings_expr_name_handles_non_name_target() -> None:
    tree = parse_source("(lambda: 1)()\n", (3, 7))
    assert dynamic_exec_findings(tree) == []


def test_runtime_class_findings_flags_changed_namedtuple_base() -> None:
    base = parse_source("class C(NamedTuple):\n    x: int\n", (3, 7))
    head = parse_source("class C(NamedTuple):\n    x: str\n", (3, 7))
    findings = runtime_class_findings(base, head)
    assert len(findings) == 1
    assert findings[0].function == "C"


def test_runtime_class_findings_method_vararg_kwarg_annotations() -> None:
    base = parse_source(
        "from dataclasses import dataclass\n@dataclass\nclass C:\n"
        "    def m(self, *args, **kwargs): ...\n",
        (3, 7),
    )
    head = parse_source(
        "from dataclasses import dataclass\n@dataclass\nclass C:\n"
        "    def m(self, *args: int, **kwargs: str): ...\n",
        (3, 7),
    )
    findings = runtime_class_findings(base, head)
    assert len(findings) == 1


def test_runtime_class_findings_ignores_new_class() -> None:
    base = parse_source("class Other:\n    x: int\n", (3, 7))
    head = parse_source(
        "from dataclasses import dataclass\n@dataclass\nclass C:\n    x: int\n", (3, 7)
    )
    assert runtime_class_findings(base, head) == []


def test_singledispatch_findings_register_decorator() -> None:
    base = parse_source(
        "from functools import singledispatch\n@singledispatch\ndef f(x):\n    return x\n"
        "@f.register\ndef _(_: int):\n    return 0\n",
        (3, 7),
    )
    head = parse_source(
        "from functools import singledispatch\n@singledispatch\ndef f(x):\n    return x\n"
        "@f.register\ndef _(_: str):\n    return 0\n",
        (3, 7),
    )
    findings = singledispatch_findings(base, head)
    assert len(findings) == 1


def test_singledispatch_findings_vararg_kwarg() -> None:
    base = parse_source(
        "from functools import singledispatch\n@singledispatch\ndef f(*args, **kwargs):\n"
        "    return 0\n",
        (3, 7),
    )
    head = parse_source(
        "from functools import singledispatch\n@singledispatch\ndef f(*args: int, **kwargs: str):\n"
        "    return 0\n",
        (3, 7),
    )
    findings = singledispatch_findings(base, head)
    assert len(findings) == 1


def test_singledispatch_findings_ignores_new_function() -> None:
    base = parse_source("def other(): ...\n", (3, 7))
    head = parse_source(
        "from functools import singledispatch\n@singledispatch\ndef f(x):\n    return x\n",
        (3, 7),
    )
    assert singledispatch_findings(base, head) == []


# --- Verdict building -----------------------------------------------------


def _passed_checks() -> list[Check]:
    return [Check(name=name, status="passed") for name in REQUIRED_CHECKS]


def test_decide_verdict_certifies_only_when_every_check_passed() -> None:
    assert decide_verdict(_passed_checks(), []) == "certified"


def test_decide_verdict_rejects_a_skipped_check() -> None:
    checks = _passed_checks()
    checks[0] = Check(name=checks[0].name, status="skipped")
    assert decide_verdict(checks, []) == "rejected"


def test_decide_verdict_rejects_a_failed_check() -> None:
    checks = _passed_checks()
    checks[0] = Check(name=checks[0].name, status="failed")
    assert decide_verdict(checks, []) == "rejected"


def test_decide_verdict_rejects_a_missing_check() -> None:
    assert decide_verdict(_passed_checks()[1:], []) == "rejected"


def test_decide_verdict_rejects_an_unknown_status() -> None:
    checks = _passed_checks()
    checks[0] = Check(name=checks[0].name, status=cast(CheckStatus, "unknown"))
    assert decide_verdict(checks, []) == "rejected"


def test_decide_verdict_rejection_reason_wins() -> None:
    reasons = [Reason(code="logic_changed", message="", line=None, function=None)]
    assert decide_verdict(_passed_checks(), reasons) == "rejected"


def test_decide_verdict_needs_human_when_only_runtime_reader() -> None:
    reasons = [Reason(code="runtime_reader", message="", line=None, function=None)]
    assert decide_verdict(_passed_checks(), reasons) == "needs_human"
