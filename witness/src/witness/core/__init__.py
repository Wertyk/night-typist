"""Pure functions over source text and ASTs. No I/O, no subprocess."""

from __future__ import annotations

from witness.core.annotations import (
    FunctionSummary,
    ast_sha256,
    bare_annotations,
    enclosing_function,
    function_summaries,
    strip_annotations,
)
from witness.core.comments import comment_list
from witness.core.diff import CompareResult, compare
from witness.core.hints import any_count
from witness.core.names import (
    added_names,
    all_names,
    builtins_names,
    classify_addition,
    typing_name_available,
)
from witness.core.readers import (
    ReaderFinding,
    annotation_reader_findings,
    dynamic_exec_findings,
    runtime_class_findings,
    singledispatch_findings,
)
from witness.core.syntax import parse_source

__all__ = [
    "CompareResult",
    "FunctionSummary",
    "ReaderFinding",
    "added_names",
    "all_names",
    "annotation_reader_findings",
    "any_count",
    "ast_sha256",
    "bare_annotations",
    "builtins_names",
    "classify_addition",
    "comment_list",
    "compare",
    "dynamic_exec_findings",
    "enclosing_function",
    "function_summaries",
    "parse_source",
    "runtime_class_findings",
    "singledispatch_findings",
    "strip_annotations",
    "typing_name_available",
]
