"""Build a disposable commit without checking out, staging or writing in the source repo."""

from __future__ import annotations

import os
import shutil
from pathlib import Path

from witness.checks.git import resolve_commit
from witness.checks.process import run
from witness.errors import WitnessError


def _git_env() -> dict[str, str]:
    # Never let inherited Git directory/index settings redirect a write to the original.
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env["GIT_CONFIG_GLOBAL"] = os.devnull
    return env


def _git(repo: Path, *args: str, stdin: str | None = None) -> str:
    result = run(["git", "--no-optional-locks", *args], cwd=str(repo), env=_git_env(), stdin=stdin)
    if result.returncode:
        raise WitnessError(f"preview git {args[0]} failed: {result.stderr.strip()}")
    return result.stdout


def _copy_files(repo: Path, destination: Path) -> None:
    # Git selects the files (including untracked, non-ignored ones); take their
    # current bytes and modes, not an earlier, partially staged version.
    paths = _git(repo, "ls-files", "--cached", "--others", "--exclude-standard", "-z")
    copied = []
    for name in paths.split("\0")[:-1]:
        source = repo / name
        if source.parent.resolve() != source.parent:
            raise WitnessError(f"cannot preview a file through a symlink: {name}")
        if not source.is_symlink() and not source.exists():
            continue  # Deleted in the working tree.
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(source, target, follow_symlinks=False)
        copied.append(name + "\0")
    # Start with an empty index, so deletions stay deleted and even tracked
    # files that now match .gitignore are included.
    _git(destination, "update-index", "--add", "-z", "--stdin", stdin="".join(copied))


def preview_commit(repo: Path, base: str, destination: Path) -> tuple[str, str] | None:
    """Return base and temporary head SHAs, or None for an unchanged tree."""

    if Path(_git(repo, "rev-parse", "--show-toplevel").strip()).resolve() != repo:
        raise WitnessError("--repo must be the root of the checkout")
    sha = resolve_commit(repo, base, env=_git_env())
    _git(
        repo,
        "clone",
        "--local",
        "--no-hardlinks",
        "--no-checkout",
        "--",
        ".",
        str(destination.resolve()),
    )
    _copy_files(repo, destination)
    if not _git(destination, "diff", "--cached", "--name-only", "-z", sha, "--"):
        return None
    _git(
        destination,
        "-c",
        "user.name=Witness",
        "-c",
        "user.email=witness@localhost",
        "commit",
        "--allow-empty",
        "-qm",
        "Witness preview",
    )
    return sha, _git(destination, "rev-parse", "HEAD").strip()
