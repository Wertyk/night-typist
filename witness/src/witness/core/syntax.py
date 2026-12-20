"""Parsing helpers. Pure: no I/O, no subprocess."""

from __future__ import annotations

import ast


def parse_source(source: str, min_python: tuple[int, int]) -> ast.Module:
    """Parse source restricted to ``min_python`` syntax.

    Raises :class:`SyntaxError` when the source does not parse under the target feature
    version, which the Witness turns into a rejection rather than a crash.
    """

    return ast.parse(source, feature_version=min_python)
