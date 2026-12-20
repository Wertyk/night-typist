"""Parsing helpers. Pure: no I/O, no subprocess."""

from __future__ import annotations

import ast
import codecs
import io
import re
import tokenize
from dataclasses import dataclass


@dataclass(frozen=True)
class Source:
    text: str
    encoding: str
    bom: bool
    endings: list[bytes]

    @classmethod
    def read(cls, blob: bytes) -> Source:
        encoding, _ = tokenize.detect_encoding(io.BytesIO(blob).readline)
        try:
            text = blob.decode(encoding)
        except (UnicodeError, LookupError) as exc:
            raise SyntaxError(f"cannot decode Python source: {exc}") from exc
        return cls(text, encoding, blob.startswith(codecs.BOM_UTF8), re.findall(rb"\r\n?|\n", blob))

    def same_format(self, other: Source) -> bool:
        if (self.encoding, self.bom) != (other.encoding, other.bom):
            return False
        # Extra hint lines may repeat the file's line ending. Mixed files are ambiguous.
        endings = set(self.endings + other.endings)
        return len(endings) <= 1 or self.endings == other.endings


def _docs(tree: ast.Module) -> list[str | None]:
    return [
        ast.get_docstring(node, clean=False)
        for node in ast.walk(tree)
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef))
    ]


def preserved_preamble(base: ast.Module, head: ast.Module) -> bool:
    if _docs(base) != _docs(head):
        return False
    start = int(ast.get_docstring(head, clean=False) is not None)
    for index, stmt in enumerate(head.body[start:], start):
        if isinstance(stmt, ast.ImportFrom) and stmt.module == "__future__":
            if index != start:
                return False
            start += 1
    return True


def parse_source(source: str, min_python: tuple[int, int]) -> ast.Module:
    """Parse source restricted to ``min_python`` syntax.

    Raises :class:`SyntaxError` when the source does not parse under the target feature
    version, which the Witness turns into a rejection rather than a crash.
    """

    return ast.parse(source, feature_version=min_python)
