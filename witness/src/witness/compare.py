"""Compare newly occupied function signature places with an unpacked stub distribution."""

from __future__ import annotations

import ast
from collections import Counter
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from email.parser import BytesHeaderParser
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import get_args

from mypy.nodes import FuncDef, OverloadedFuncDef

from witness.checks.git import ensure_clean, export_tree, head_sha, resolve_commit, resolve_inside
from witness.checks.sources import matching_files, module_name, source_roots
from witness.checks.stub_types import Program, Verdict, judge
from witness.core.annotations import Function, functions, signature
from witness.errors import WitnessError


@dataclass(frozen=True)
class Place:
    file: str
    qualname: str
    line: int
    slot: str
    ours: str
    theirs: str | None
    verdict: Verdict

    def __post_init__(self) -> None:
        if not (self.file and self.qualname and self.slot and self.ours and self.line > 0):
            raise WitnessError("incomplete comparison place")
        if self.verdict not in get_args(Verdict) or (
            self.theirs is None and self.verdict not in ("open", "missing")
        ):
            raise WitnessError("invalid comparison verdict")

    def to_dict(self) -> dict[str, object]:
        return {
            "file": self.file,
            "qualname": self.qualname,
            "line": self.line,
            "place": self.slot,
            "ours": self.ours,
            "theirs": self.theirs,
            "verdict": self.verdict,
        }


def _distribution(directory: Path) -> dict[str, str]:
    metadata = list(directory.glob("*.dist-info/METADATA"))
    if len(metadata) != 1:
        raise WitnessError("--stubs must contain one distribution with .dist-info/METADATA")
    path = resolve_inside(directory, str(metadata[0]), "--stubs")
    info = BytesHeaderParser().parsebytes(path.read_bytes())
    package, version = info.get("Name", "").strip(), info.get("Version", "").strip()
    if not package or not version:
        raise WitnessError("--stubs metadata requires a package name and version")
    return {"package": package, "version": version}


def _stub_modules(directory: Path) -> dict[str, Path]:
    modules: dict[str, Path] = {}
    for path in sorted(directory.rglob("*.pyi")):
        # PEP 561 wheels store pkg.mod as pkg-stubs/mod.pyi.
        first, *rest = module_name(path, (directory,)).split(".")
        name = ".".join([first.removesuffix("-stubs"), *rest])
        if name in modules:
            raise WitnessError(f"multiple stub files for {name}")
        modules[name] = resolve_inside(directory, str(path), "--stubs")
    if not modules:
        raise WitnessError("--stubs contains no .pyi files")
    return modules


def _definitions(tree: ast.Module) -> Iterator[tuple[str, int, Function]]:
    counts: Counter[str] = Counter()
    for name, fn in functions(tree):
        counts[name] += 1
        yield name, counts[name], fn


@dataclass(frozen=True)
class Addition:
    file: str
    module: str
    name: str
    occurrence: int
    line: int
    place: str
    hint: ast.expr

    @property
    def fullname(self) -> str:
        return f"{self.module}.{self.name}"


def _additions(
    path: str, module: str, before: Path, after: Path, min_python: tuple[int, int]
) -> Iterator[Addition]:
    base = ast.parse(before.read_bytes() if before.exists() else b"", filename=path)
    head = ast.parse(after.read_bytes(), filename=path, feature_version=min_python)
    prior = {(name, index): signature(fn) for name, index, fn in _definitions(base)}
    for name, index, fn in _definitions(head):
        old = prior.get((name, index), {})
        for place, hint in signature(fn).items():
            if hint is not None and old.get(place) is None:
                yield Addition(path, module, name, index, fn.lineno, place, hint)


class _Comparison:
    def __init__(self, source: Program, stubs: Program, modules: dict[str, Path]) -> None:
        self.source = source
        self.stubs = stubs
        self.signatures = {
            (f"{module}.{name}", fn.lineno): signature(fn)
            for module, path in modules.items()
            for name, fn in functions(ast.parse(path.read_bytes(), filename=str(path)))
        }

    def compare(self, item: Addition) -> Place:
        theirs, verdict = self._opinion(item)
        return Place(
            item.file, item.name, item.line, item.place, ast.unparse(item.hint), theirs, verdict
        )

    def _opinion(self, item: Addition) -> tuple[str | None, Verdict]:
        stub = self.stubs.function(item.fullname, item.occurrence)
        if stub is None:
            return None, "missing"
        if isinstance(stub, OverloadedFuncDef) or (stub.is_overload and not stub.is_property):
            return None, "open"
        hints = self.signatures.get((stub.fullname, stub.line), {})
        if item.place not in hints:
            return None, "missing"
        hint = hints[item.place]
        if hint is None:
            return None, "open"
        source = self.source.function(item.fullname, item.occurrence)
        ours = None
        if isinstance(source, FuncDef) and source.line == item.line:
            ours = self.source.annotation(source, item.place, item.hint)
        theirs = self.stubs.annotation(stub, item.place, hint)
        return ast.unparse(hint), judge(ours, theirs, self.source, self.stubs)


def compare_hints(
    repo: Path,
    base: str,
    head: str,
    patterns: Sequence[str],
    stubs: Path,
    python_path: Sequence[str],
    min_python: tuple[int, int],
) -> dict[str, object]:
    repo, stubs = repo.resolve(), stubs.resolve()
    base = resolve_commit(repo, base)
    head = resolve_commit(repo, head)
    if head_sha(repo) != head:
        raise WitnessError(f"{repo} is not at the requested head {head}")
    ensure_clean(repo)
    roots = source_roots(repo, python_path)
    files = matching_files(repo, patterns, roots)
    distribution = _distribution(stubs)
    answers = _stub_modules(stubs)
    modules: dict[str, Path] = {}
    additions: list[Addition] = []
    with TemporaryDirectory(prefix="witness-compare-") as directory:
        snapshot = export_tree(repo, base, Path(directory))
        for path in files:
            target = resolve_inside(repo, path, "--files")
            module = module_name(target, roots)
            before = resolve_inside(snapshot, path, "--files", missing_ok=True)
            additions.extend(_additions(path, module, before, target, min_python))
            modules[module] = target
    places: list[Place] = []
    if additions:
        comparison = _Comparison(
            Program(modules, roots, min_python), Program(answers, [stubs], min_python), answers
        )
        places = [comparison.compare(item) for item in additions]
    totals = Counter(place.verdict for place in places)
    return {
        "schema_version": 1,
        "base": base,
        "head": head,
        "stubs": distribution,
        "totals": {key: totals[key] for key in get_args(Verdict)},
        "places": [place.to_dict() for place in places],
    }
