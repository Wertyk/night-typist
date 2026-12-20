"""The Witness: a deterministic check that a night shift changed annotations only."""

from typing import Final

FORMAT_VERSION: Final = 1


def describe() -> str:
    """Return a one-line description of the verifier."""
    return f"witness v{FORMAT_VERSION}: annotations only, byte for byte"
