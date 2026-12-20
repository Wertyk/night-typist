"""Comment comparison. Pure: reads source text with ``tokenize``."""

from __future__ import annotations

import io
import tokenize


def comment_list(source: str) -> list[str]:
    """Return every comment token in order, including its ``#`` marker.

    Two versions of a file must produce the identical list, which rules out ``# type:``,
    ``# type: ignore`` and ``# noqa`` comments as well as any other comment edit.
    """

    tokens = tokenize.generate_tokens(io.StringIO(source).readline)
    return [token.string for token in tokens if token.type == tokenize.COMMENT]
