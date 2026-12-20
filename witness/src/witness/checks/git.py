"""Git interactions: validating the checkout and reading the two versions."""

from __future__ import annotations

import io
import re
import subprocess
import tarfile
import tempfile
from dataclasses import dataclass
from pathlib import Path

from witness.checks.process import run
from witness.errors import WitnessError


@dataclass(frozen=True)
class ChangeEntry:
    status: str
    path: str
    old_path: str | None = None


def _oid(value: str) -> str:
    """Only full Git object ids can occupy revision slots in diff and archive."""
    if not re.fullmatch(r"[0-9a-f]{40}(?:[0-9a-f]{24})?", value):
        raise WitnessError("expected a full Git object id")
    return value


def head_sha(repo: Path) -> str:
    """Return the commit the checkout is on."""

    proc = run(["git", "rev-parse", "HEAD"], cwd=str(repo))
    if proc.returncode != 0:
        raise WitnessError(f"`{repo}` is not a git repository: {proc.stderr.strip()}")
    return _oid(proc.stdout.strip())


def resolve_commit(repo: Path, revision: str, *, env: dict[str, str] | None = None) -> str:
    """One batch record, never a command-line operand, even for an option-like ref."""
    error = f"expected a commit for {revision!r}"
    if not revision or any(c in revision for c in "\r\n\0"):
        raise WitnessError(error)

    def lookup(spec: str) -> tuple[str, str]:
        proc = run(
            ["git", "cat-file", "--batch-check=%(objectname) %(objecttype)"],
            cwd=str(repo),
            env=env,
            stdin=spec + "\n",
        )
        name, _, kind = proc.stdout.removesuffix("\n").partition(" ")
        if proc.returncode or kind not in {"commit", "tag"}:
            raise WitnessError(error)
        return _oid(name), kind

    # Peel only after resolution: a suffix would change a :/message search.
    oid, kind = lookup(revision)
    if kind == "tag":
        oid, kind = lookup(f"{oid}^{{commit}}")
        if kind != "commit":
            raise WitnessError(error)
    return oid


def ensure_clean(repo: Path) -> None:
    """Refuse to certify against a dirty checkout."""

    proc = run(["git", "--no-optional-locks", "status", "--porcelain"], cwd=str(repo))
    if proc.returncode != 0:
        raise WitnessError(f"could not read git status: {proc.stderr.strip()}")
    if proc.stdout.strip():
        raise WitnessError(
            f"`{repo}` has uncommitted changes; the Witness never modifies the repository"
        )


def tracked_files(repo: Path) -> list[str]:
    """List paths in the clean checkout, not ignored files or Git metadata."""

    proc = run(["git", "ls-files", "-z"], cwd=str(repo))
    if proc.returncode != 0:
        raise WitnessError(f"could not list tracked files: {proc.stderr.strip()}")
    return sorted(proc.stdout.split("\0")[:-1])


def resolve_inside(repo: Path, arg: str, what: str, *, missing_ok: bool = False) -> Path:
    """Resolve symlinks before letting any tool consume a checkout path."""

    path = (repo / arg).resolve()
    if not path.is_relative_to(repo):
        raise WitnessError(f"{what} {arg!r} resolves outside the checkout")
    if missing_ok and not path.exists():
        return path
    if path.is_dir() and what in ("--tests", "--python-path"):
        return path
    if what == "--python-path" or not path.is_file():
        raise WitnessError(f"invalid {what} path {arg!r} in {repo}")
    return path


def diff_changes(repo: Path, base: str, head: str) -> list[ChangeEntry]:
    """List every path changed between ``base`` and ``head``, with its status."""

    name_status = run(
        ["git", "diff", "--name-status", "-z", "--find-renames", _oid(base), _oid(head), "--"],
        cwd=str(repo),
    )
    if name_status.returncode != 0:
        raise WitnessError(f"git diff failed: {name_status.stderr.strip()}")

    entries: list[ChangeEntry] = []
    fields = iter(name_status.stdout.split("\0")[:-1])
    for status in fields:
        old = next(fields) if status.startswith(("R", "C")) else None
        entries.append(ChangeEntry(status=status, path=next(fields), old_path=old))
    return entries


def mode_changes(repo: Path, base: str, head: str) -> list[str]:
    """Return paths whose file mode changed."""

    summary = run(["git", "diff", "--summary", _oid(base), _oid(head), "--"], cwd=str(repo))
    if summary.returncode != 0:
        raise WitnessError(f"git diff --summary failed: {summary.stderr.strip()}")
    paths: list[str] = []
    for line in summary.stdout.splitlines():
        if line.startswith(" mode change "):
            paths.append(line.split()[-1])
    return paths


def file_at(repo: Path, sha: str, path: str) -> bytes:
    """Read ``path`` as it exists in ``sha`` from the object database."""

    if "\0" in path or "\0" in sha:
        raise WitnessError("invalid Git blob name")
    proc = subprocess.run(
        ["git", "cat-file", "--batch", "-Z"],
        cwd=repo,
        input=f"{sha}:{path}\0".encode(),
        capture_output=True,
        timeout=300,
        check=False,
    )
    # Missing objects also exit zero. Require a single, complete binary blob.
    header, _, payload = proc.stdout.partition(b"\0")
    match = re.fullmatch(rb"[0-9a-f]{40}(?:[0-9a-f]{24})? blob (\d+)", header)
    if (
        proc.returncode
        or not match
        or not payload.endswith(b"\0")
        or len(payload) != int(match[1]) + 1
    ):
        raise WitnessError(f"could not read {path} at {sha}")
    return payload[:-1]


def export_tree(repo: Path, sha: str, destination: Path) -> Path:
    """Export the tree and return its canonical root, even under a symlinked TMPDIR."""

    destination = destination.resolve()
    destination.mkdir(parents=True, exist_ok=True)
    proc = subprocess.run(
        ["git", "archive", "--format=tar", _oid(sha)],
        cwd=repo,
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        raise WitnessError(f"git archive failed: {proc.stderr.decode('utf-8', 'replace').strip()}")
    with tarfile.open(fileobj=io.BytesIO(proc.stdout), mode="r:") as tar:
        tar.extractall(path=destination, filter="data")
    return destination


def make_temp_dir(prefix: str) -> Path:
    """Create a temporary directory the Witness owns and cleans up."""

    return Path(tempfile.mkdtemp(prefix=prefix))
