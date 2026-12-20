"""Survey bridge for the certify-only 02 CLI. Never import the target project."""

import ast
import hashlib
import json
import sys
from dataclasses import asdict
from pathlib import Path

from witness.core import annotation_reader_findings, function_summaries

BRANCHES = (
    ast.If,
    ast.IfExp,
    ast.For,
    ast.AsyncFor,
    ast.While,
    ast.ExceptHandler,
    ast.comprehension,
)


def complexity(fn: ast.AST) -> int:
    score = 1
    for node in ast.walk(fn):
        if isinstance(node, BRANCHES):
            score += 1
        elif isinstance(node, ast.BoolOp):
            score += len(node.values) - 1
    return score


def survey_file(root: Path, path: Path) -> dict[str, object]:
    source = path.read_bytes()
    tree = ast.parse(source, filename=str(path))
    scores = {
        node.lineno: complexity(node)
        for node in ast.walk(tree)
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
    }
    return {
        "path": path.relative_to(root).as_posix(),
        "content_hash": hashlib.sha256(source).hexdigest(),
        "reads_annotations": bool(annotation_reader_findings(tree)),
        "functions": [
            {**asdict(fn), "complexity": scores[fn.line]}
            for fn in function_summaries(tree)
        ],
    }


repo, pattern, sha = sys.argv[1:]
root = Path(repo).resolve()
files = [
    survey_file(root, p)
    for p in sorted(root.glob(pattern))
    if p.is_file() and p.resolve().is_relative_to(root)
]
print(json.dumps({"schema_version": 1, "sha": sha, "files": files}))
