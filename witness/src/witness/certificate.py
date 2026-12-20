"""Certificate data model for the Witness.

The certificate is a plain JSON document. These types describe its shape and keep the
serialisation in one place so every caller produces the same fields.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

Verdict = Literal["certified", "rejected", "needs_human"]
CheckStatus = Literal["passed", "failed", "skipped"]

# Reason codes that make a change rejected outright (exit 1).
REJECTION_CODES = frozenset(
    {
        "scope",
        "syntax_error",
        "comment_changed",
        "bare_annotation",
        "logic_changed",
        "name_collision",
        "unknown_name",
        "unavailable_import",
        "missing_future_import",
        "import_failed",
        "tests_failed",
        "mypy_error",
        "hint_contradicted",
    }
)

# Every check that must run and pass before a change may be certified.
REQUIRED_CHECKS = (
    "scope",
    "syntax",
    "comments",
    "same_program",
    "imports",
    "mypy",
    "tests",
    "runtime_evidence",
)


@dataclass(frozen=True)
class Reason:
    """Why the Witness rejected a change or asked for a human."""

    code: str
    message: str
    line: int | None
    function: str | None

    def to_dict(self) -> dict[str, object]:
        return {
            "code": self.code,
            "message": self.message,
            "line": self.line,
            "function": self.function,
        }


@dataclass(frozen=True)
class Check:
    """One named check and how it fared."""

    name: str
    status: CheckStatus

    def to_dict(self) -> dict[str, object]:
        return {"name": self.name, "status": self.status}


def decide_verdict(checks: list[Check], reasons: list[Reason]) -> Verdict:
    """Build the verdict from the finished checks and reasons.

    ``certified`` is only possible when every required check is present and has the
    status ``passed``. A skipped, missing, failed or unknown-status check can never
    certify.
    """

    if any(reason.code in REJECTION_CODES for reason in reasons):
        return "rejected"
    if any(reason.code in {"runtime_reader", "import_unverified"} for reason in reasons):
        return "needs_human"
    statuses = {check.name: check.status for check in checks}
    if all(statuses.get(name) == "passed" for name in REQUIRED_CHECKS):
        return "certified"
    return "rejected"


@dataclass(frozen=True)
class FunctionRecord:
    """A function in the changed file and what the runtime saw."""

    qualname: str
    line: int
    annotated: bool
    witnessed: bool
    any_places: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, object]:
        return {
            "qualname": self.qualname,
            "line": self.line,
            "annotated": self.annotated,
            "witnessed": self.witnessed,
            "any_places": self.any_places,
        }


@dataclass
class Certificate:
    """The document printed to stdout."""

    schema_version: int
    verdict: Verdict
    file: str
    base_sha: str
    head_sha: str
    ast_sha256: str
    file_sha256: str
    min_python: str
    functions: list[FunctionRecord] = field(default_factory=list)
    any_count: int = 0
    new_places: list[str] = field(default_factory=list)
    new_any_places: list[str] = field(default_factory=list)
    advice: list[str] = field(default_factory=list)
    checks: list[Check] = field(default_factory=list)
    reasons: list[Reason] = field(default_factory=list)
    tools: dict[str, str] = field(default_factory=dict)
    imported_versions: list[str] = field(default_factory=list)
    static_only_versions: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, object]:
        return {
            "schema_version": self.schema_version,
            "verdict": self.verdict,
            "file": self.file,
            "base_sha": self.base_sha,
            "head_sha": self.head_sha,
            "ast_sha256": self.ast_sha256,
            "file_sha256": self.file_sha256,
            "min_python": self.min_python,
            "functions": [fn.to_dict() for fn in self.functions],
            "any_count": self.any_count,
            "new_places": self.new_places,
            "new_any_places": self.new_any_places,
            "checks": [check.to_dict() for check in self.checks],
            "reasons": [reason.to_dict() for reason in self.reasons],
            "tools": self.tools,
            "imported_versions": self.imported_versions,
            "static_only_versions": self.static_only_versions,
        }
