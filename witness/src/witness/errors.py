"""Errors that mean the Witness itself failed, never a verdict."""

from __future__ import annotations


class WitnessError(Exception):
    """The Witness could not complete; the caller exits with code 2."""


class ToolNotFoundError(WitnessError):
    """A required external tool is missing."""


class ToolTimeoutError(WitnessError):
    """A subprocess exceeded its time budget."""
