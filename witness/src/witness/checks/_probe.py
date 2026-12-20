"""Standalone import probe. Keep runnable with only the Python 3.7+ standard library."""

from __future__ import annotations

import contextlib
import importlib
import json
import os
import sys
from types import FunctionType, ModuleType
from typing import Any, NoReturn


def _deny(*args: object, **kwargs: object) -> NoReturn:
    raise PermissionError("network and child processes are disabled during Witness imports")


def _audit(event: str, args: tuple[object, ...]) -> None:
    if (
        event.startswith(("socket.", "subprocess.", "os.exec", "os.spawn", "os.posix_spawn"))
        or event == "os.system"
    ):
        _deny()


def _offline() -> None:
    if hasattr(sys, "addaudithook"):
        sys.addaudithook(_audit)
    else:
        # 3.7 predates audit hooks. Block the underlying socket constructors and DNS.
        import _socket
        import socket
        import subprocess

        for module in (socket, _socket):
            for name in (
                "socket",
                "socketpair",
                "getaddrinfo",
                "gethostbyname",
                "gethostbyaddr",
                "getnameinfo",
                "gethostbyname_ex",
            ):
                setattr(module, name, _deny)
        for module, name in ((subprocess, "Popen"), (os, "system"), (os, "posix_spawn")):
            setattr(module, name, _deny)


def _kind(value: object) -> str:
    cls = type(value)
    return f"{cls.__module__}.{cls.__qualname__}"


def _class_shape(cls: type) -> dict[str, object]:
    namespace = vars(cls)
    # Never evaluate a lazy annotation to gather evidence.
    return {
        "keys": sorted(set(namespace) - {"__annotations__", "__annotate__", "__annotate_func__"}),
        "dataclass": list(namespace.get("__dataclass_fields__", {})),
        "namedtuple": list(namespace.get("_fields", ())) if issubclass(cls, tuple) else [],
        "required": sorted(namespace.get("__required_keys__", ())),
        "optional": sorted(namespace.get("__optional_keys__", ())),
        "slots": namespace.get("__slots__"),
    }


def _nested_classes(cls: type, prefix: str, result: dict[str, Any]) -> None:
    for key, value in vars(cls).items():
        if isinstance(value, type) and value.__qualname__ == cls.__qualname__ + "." + key:
            name = prefix + "." + key
            result[name] = {"doc": value.__doc__, **_class_shape(value)}
            _nested_classes(value, name, result)


def snapshot(module: ModuleType) -> dict[str, Any]:
    result: dict[str, Any] = {"__doc__": module.__doc__}
    for name, value in vars(module).items():
        if name == "__annotate__":
            continue
        if not name.startswith("_"):
            result[name] = {"type": _kind(value)}
        if isinstance(value, (type, FunctionType)) and value.__module__ == module.__name__:
            result[name] = {"type": _kind(value), "doc": value.__doc__}
            if isinstance(value, type):
                result[name].update(_class_shape(value))
                _nested_classes(value, name, result)
    return result


def probe(name: str, target: str) -> dict[str, Any]:
    try:
        module = importlib.import_module(name)
    except BaseException as exc:
        return {"error": f"{_kind(exc)}: {exc}"}
    if not module.__file__ or not os.path.samefile(module.__file__, target):
        raise ImportError("import resolved to a different file")
    return {"surface": snapshot(module)}


def main() -> None:
    _, version, name, target, *roots = sys.argv
    if version != f"{sys.version_info.major}.{sys.version_info.minor}":
        print(json.dumps({"wrong_interpreter": sys.version}))
        return
    _offline()
    sys.path[:0] = roots
    with contextlib.redirect_stdout(sys.stderr):
        data = probe(name, target)
    print(json.dumps(data))


if __name__ == "__main__":
    main()
