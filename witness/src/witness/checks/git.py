"""Git interactions: validating the checkout and reading the two versions."""

from __future__ import annotations

import io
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


def head_sha(repo: Path) -> str:
    """Return the commit the checkout is on."""

    proc = run(["git", "-C", str(repo), "rev-parse", "HEAD"])
    if proc.returncode != 0:
        raise WitnessError(f"`{repo}` is not a git repository: {proc.stderr.strip()}")
    return proc.stdout.strip()


def resolve_commit(repo: Path, revision: str) -> str:
    """Resolve one Git revision, peeling annotated tags and rejecting non-commits."""

    def verify(spec: str) -> str:
        proc = run(["git", "-C", str(repo), "rev-parse", "--verify", "--end-of-options", spec])
        if proc.returncode != 0 or proc.stdout.startswith("^"):
            raise WitnessError(f"expected a commit for {revision!r}: {proc.stderr.strip()}")
        return proc.stdout.strip()

    # Resolve first: appending ^{commit} directly would change a :/message search.
    oid = verify(revision)
    return verify(f"{oid}^{{commit}}")


def ensure_clean(repo: Path) -> None:
    """Refuse to certify against a dirty checkout."""

    proc = run(["git", "--no-optional-locks", "-C", str(repo), "status", "--porcelain"])
    if proc.returncode != 0:
        raise WitnessError(f"could not read git status: {proc.stderr.strip()}")
    if proc.stdout.strip():
        raise WitnessError(
            f"`{repo}` has uncommitted changes; the Witness never modifies the repository"
        )


def tracked_files(repo: Path) -> list[str]:
    """List paths in the clean checkout, not ignored files or Git metadata."""

    proc = run(["git", "-C", str(repo), "ls-files", "-z"])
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
        ["git", "-C", str(repo), "diff", "--name-status", "--find-renames", base, head]
    )
    if name_status.returncode != 0:
        raise WitnessError(f"git diff failed: {name_status.stderr.strip()}")

    entries: list[ChangeEntry] = []
    for line in name_status.stdout.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        status = parts[0]
        if status.startswith(("R", "C")):
            entries.append(ChangeEntry(status=status, path=parts[2], old_path=parts[1]))
        else:
            entries.append(ChangeEntry(status=status, path=parts[1]))
    return entries


def mode_changes(repo: Path, base: str, head: str) -> list[str]:
    """Return paths whose file mode changed."""

    summary = run(["git", "-C", str(repo), "diff", "--summary", base, head])
    if summary.returncode != 0:
        raise WitnessError(f"git diff --summary failed: {summary.stderr.strip()}")
    paths: list[str] = []
    for line in summary.stdout.splitlines():
        if line.startswith(" mode change "):
            paths.append(line.split()[-1])
    return paths


def file_at(repo: Path, sha: str, path: str) -> bytes:
    """Read ``path`` as it exists in ``sha`` from the object database."""

    proc = subprocess.run(
        ["git", "-C", str(repo), "cat-file", "blob", f"{sha}:{path}"],
        capture_output=True,
        timeout=300,
        check=False,
    )
    if proc.returncode != 0:
        detail = proc.stderr.decode("utf-8", "replace").strip()
        raise WitnessError(f"could not read {path} at {sha}: {detail}")
    return proc.stdout


def export_tree(repo: Path, sha: str, destination: Path) -> Path:
    """Export the tree and return its canonical root, even under a symlinked TMPDIR."""

    destination = destination.resolve()
    destination.mkdir(parents=True, exist_ok=True)
    proc = subprocess.run(
        ["git", "-C", str(repo), "archive", "--format=tar", sha],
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
