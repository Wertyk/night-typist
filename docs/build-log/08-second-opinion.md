# 08 · A second opinion: how often do others agree?

Implemented with Tirion.

## Why

The Witness proves that a change is harmless. It does not prove that a hint is the one a good maintainer would write. For four of our libraries
people have published stubs by hand: `types-boltons`, `types-cachetools` and `types-jmespath` (typeshed) and `sortedcontainers-stubs`. The crew never sees
them during a shift. In the morning we compare, like a teacher with an answer key, and publish the result whatever it is.

## `witness compare`

```
uv run --project witness witness compare --repo <clone> --base <revision> --head <revision> --files 'boltons/*.py' --stubs <dir> [--python-path src] [--min-python 3.7]
```

Compares each hint that exists at `--head` and not at `--base` with the same place in the stubs: each parameter and the return value of each function and
method. JSON on stdout like the other commands, validated shape, stable order:

```
{ "schema_version": 1, "base": "...", "head": "...", "stubs": { "package": "types-boltons", "version": "..." },
  "totals": { "same": 0, "wider": 0, "narrower": 0, "different": 0, "open": 0, "missing": 0 },
  "places": [ { "file", "qualname", "line", "place": "return" | "<parameter>", "ours": "str | None", "theirs": "str", "verdict": "wider" } ] }
```

| Verdict | Meaning |
|---|---|
| `same` | the same type after normalising: aliases resolved, `Optional`/`Union`/`typing.List` spelling, order of a union, module prefixes, quotes |
| `wider` / `narrower` | ours accepts more / fewer values than theirs, proven by the type checker, not guessed from the text |
| `different` | neither |
| `open` | the stub has no annotation, has overloads, or leaves part of a compatible type unspecified (`Any`, `Incomplete`, a type variable) |
| `missing` | the function is not in the stub, or the parameter has another name there |

An unclear case is never `same`. `open` and `missing` are no agreement and no disagreement; they are counted separately and shown.

How to prove `wider` and `narrower` is your choice. mypy 2.5.0 is pinned, so its API is an option, and so is a generated probe module checked by mypy;
the stub and the source share a module name, so take care that each side resolves to its own meaning and that `LRI` from the stub and `LRI` from the source count as one class.
When the checker cannot decide, the verdict is `different`.

Beware: installed stub packages change what mypy believes about the library. They must never be in the environment that runs `certify`, `preview` or `survey`. So they are
not a dependency and not a group in `pyproject.toml`. `witness compare --stubs` takes a directory; document the one-line command that downloads a
pinned version into a directory outside the environment, with its hash checked. `certify` must not read that directory, and a test shows it.

## Running it after the shift

From the project root, choose **one** of these Bash commands per library. Each downloads a pinned wheel into its own empty directory, verifies the release hash and installs no dependencies. The two hashes on each line come from `uv pip compile --generate-hashes`; `--only-binary :all:` permits only wheels. Never activate these directories or put them on `PYTHONPATH` or `MYPYPATH`.

```bash
uv pip install --python witness/.venv/bin/python --target witness/.local/stubs/boltons --no-deps --only-binary :all: --require-hashes -r - <<< 'types-boltons==26.2.0.20261218 --hash=sha256:26e2ba3f1120c62940a5445c2b98181c618e580340d495c7a8267df276d04dfb --hash=sha256:5c566dc43177f1b6aafc74faa9c14102790e2e6890bc892b2653b469f5b8572a'
uv pip install --python witness/.venv/bin/python --target witness/.local/stubs/cachetools --no-deps --only-binary :all: --require-hashes -r - <<< 'types-cachetools==7.0.0.20260713 --hash=sha256:6db9bcc7a3840d39e91c04117d85a9d0937eacc9d14d12a873e2b01a2d24a71d --hash=sha256:f1acf079e9c66a81e096a897ef0b261a82117cf856834e37b4bd0c9a116a076a'
uv pip install --python witness/.venv/bin/python --target witness/.local/stubs/jmespath --no-deps --only-binary :all: --require-hashes -r - <<< 'types-jmespath==1.1.0.20260724 --hash=sha256:ad965080d2ef25f4dc95da30819be559597c4301efc0311a9571b2ce8fc62c32 --hash=sha256:cd429dab3bb2f339a5a546f444f2f96c30cb1f31395590fb1d609ed13624d919'
uv pip install --python witness/.venv/bin/python --target witness/.local/stubs/sortedcontainers --no-deps --only-binary :all: --require-hashes -r - <<< 'sortedcontainers-stubs==2.4.3 --hash=sha256:4496109dfa6645e4b675f57fbc7e42ec4d1bed2c74aab7fa379e0795e49fe406 --hash=sha256:ba172daceda4bd617d2f6ffd24582261a494da92705409651967faa40ebc75dd'
```

Pass the **target directory** (including its single `.dist-info/METADATA`) to `--stubs`, not the `*-stubs` subdirectory. For example:

```bash
uv run --project witness witness compare --repo "$clone" --base "$base" --head "$head" --files 'src/cachetools/*.py' --python-path src --min-python 3.11 --stubs witness/.local/stubs/cachetools
```

Use a clean checkout at the requested head. `--base` and `--head` each take a Git revision naming one commit, for example `HEAD~1` and `HEAD`. The report always gives full commit IDs. `--files` and `--python-path` are repeatable, as in `survey`. Output is ordered by file, definition line at head, then parameter declaration order and return. A place already annotated at base is excluded, even if its spelling changed. `theirs` is `null` when the stub has no single written hint. A completed comparison exits 0 regardless of agreement; a tool or input error exits 2 with diagnostics on stderr and no report.

The source syntax floor defaults to 3.7. For type resolution, mypy 2.5.0 targets the requested version or its oldest supported target (3.10), whichever is newer. Two independent mypy builds resolve imports and aliases without executing either package. Only then are classes matched by fully qualified name for equality and subtype checks. Unresolved or partially unknown types cannot earn agreement.

## Try it

Clones of the libraries are in `~/Projects/night-typist-spike/libs` and `~/Projects/night-typist-spike/boltons`: copy, do not change. Hand-write hints for about 15 functions
in copies of boltons and cachetools, so that each verdict occurs, and compare. Write the table of what came out into this file, with the cases where you, reading both, would have decided
differently from the tool. If there are such cases, fix the tool, not the table.

### Rehearsal results

I copied the package trees at boltons `d31d821` and cachetools `e1d6511` into disposable Git fixtures and hand-annotated 15 functions. I ran `compare` with the pins above, `boltons/*.py` at 3.7 and `src/cachetools/*.py` at 3.11 with source root `src`. The unit counted here is one new parameter or return annotation, **not** a function.

| Library | Functions | Places | Same | Wider | Narrower | Different | Open | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| boltons | 8 | 15 | 8 | 1 | 0 | 1 | 4 | 1 |
| cachetools | 7 | 16 | 6 | 2 | 2 | 0 | 5 | 1 |
| Total | 15 | 31 | 14 | 3 | 2 | 1 | 9 | 2 |

| Function | What I compared | Result |
|---|---|---|
| `clamp` | `int \| float` vs `FloatInt` for all three arguments; `float` return | 4 same |
| `ceil` | `float` input and `int` return vs overloads | 2 open |
| `Bits.__or__` | `'Bits'` input and `Bits` return | 2 same |
| `Bits.as_list` | `List[bool]` vs `list[bool]` | same |
| `Bits.as_hex` | `str \| None` vs `str` | wider |
| `Bits.as_bytes` | Deliberately wrote `str` instead of `bytes` | different |
| `Bits.from_int` | `int` and `Bits` vs no hint; `Optional[int]` vs `int \| None` | 2 open, 1 same |
| `Bits.__repr__` | `str` return; method absent | missing |
| `Cache.__init__` | `int` vs `float` for `maxsize`; `None` return | narrower, same |
| `Cache.__repr__` | `str` return; method absent | missing |
| `Cache.__getitem__` | `object` vs `_KT` and `_VT` | 2 open |
| `Cache.__len__` | `int` return | same |
| `Cache.pop` | `object` for both parameters and return vs overloads | 3 open |
| `hashkey` | `Hashable` for both variadics; `tuple[Hashable, ...]` return | 3 same |
| `methodkey` | `object` vs `Unused` for `self`; `object` and `str` vs `Hashable`; `tuple[object, ...]` vs `tuple[Hashable, ...]` | same, wider, narrower, wider |

Two places initially disagreed with my reading: `methodkey`'s `*args` and return. Mypy accepts `object` and `Hashable` in both directions because `object` defines `__hash__`. That does not make them identical: a list is an object but is not hashable. The comparison now requires equality of normalized types for `same`. For mutual assignability it asks mypy to check a concrete counterexample, including inside the tuple. Both places came back `wider` on the rerun. No manual overrides or remaining discrepancies.

## Done when

`pnpm check:witness` passes, coverage of new code at least 90%, tests first, SonarQube's defaults apply (cognitive complexity 15). AGENTS.md mentions the command. Only `witness/`, `AGENTS.md` and
this file change. Do not commit.

Showing the result on the morning page is a later brief. A live shift runs on this machine: never write to `~/Projects/night-typist`, never stop processes you did not start.

### Review: eight real changes of the night model

Run on eight certified boltons batches of the night model (`~/Projects/night-typist-spike/re3-*`, base `d31d821`, full commit ids): 92 places, 34 same, 2 wider, 2 narrower, 4 different, 37 open, 13
missing. The 34 and the 2 + 2 are right when read by hand; `FilePerms.from_path(path: str)` against `StrOrBytesPath` is a fair criticism of the crew.

1. **All four `different` are not.** `Iterator[_T]` against `Generator[Incomplete]` (twice), `Iterator[object]` against `Iterator[Any]`, `Iterable[_T]` against `Iterable[_VT]`: the stub leaves the
   deciding part open. If `Any`, `Incomplete` or a type variable stands anywhere inside their type, compare what is definite: when the definite part contradicts ours (`list[Any]` against `dict`), it is
   `different`, otherwise `open`. `Generator` is an `Iterator`.
2. `FilePerms` against `Self` as a return type is `open` today. `Self` is definite: ours is `wider`.
3. `--head HEAD` fails with "is not at the requested head HEAD". Resolve any revision for `--base` and `--head` and print the full ids in the result.
4. Rerun the eight and put the new totals here, with each `wider`, `narrower` and `different` in a table.

`pnpm check:witness` passes. Do not commit.

#### Review results

I ran `compare` on independent local clones of the eight batches with `--base d31d821 --head HEAD --files 'boltons/*.py'`, the default 3.7 floor and `types-boltons` 26.2.0.20261218. All eight reports resolved the base to `d31d821d56c8f7756af9c30a864077f2e5855321`.

| Batch | Head | Places | Same | Wider | Narrower | Different | Open | Missing |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `re3-dictutils` | `571ce7d148b96b1d40a85c2dfb6887cf1c365af0` | 15 | 2 | 0 | 0 | 0 | 10 | 3 |
| `re3-fileutils` | `5f036068fa43af624d875d8f76602d72d3163ac6` | 8 | 4 | 2 | 1 | 0 | 0 | 1 |
| `re3-formatutils` | `19467c017f51e1f7cfeb09fa30cb64b5315dfa63` | 8 | 6 | 0 | 0 | 0 | 1 | 1 |
| `re3-iterutils` | `96f152ca5d480729919c5c2559d67a6d899e7b12` | 15 | 0 | 0 | 0 | 0 | 15 | 0 |
| `re3-setutils` | `e61356bfc28077e6b1634911dafff29d047f4104` | 9 | 2 | 0 | 0 | 0 | 2 | 5 |
| `re3-socketutils` | `6aca8278ee85ecd43d8c049b2f8e02e06effebcc` | 10 | 9 | 0 | 1 | 0 | 0 | 0 |
| `re3-strutils` | `7e5224a120c9be305c9b5ff5da414e067d0aae06` | 12 | 9 | 0 | 0 | 0 | 0 | 3 |
| `re3-urlutils` | `bd05b5b63013777a916f9313c03c304361b1c059` | 15 | 2 | 2 | 0 | 0 | 11 | 0 |
| **Total** | | **92** | **34** | **4** | **2** | **0** | **39** | **13** |

All six disagreements, with definition lines at head:

| File:line | Function | Place | Ours | Stub | Verdict |
|---|---|---|---|---|---|
| `fileutils.py:165` | `FilePerms.from_int` | return | `FilePerms` | `Self` | wider |
| `fileutils.py:181` | `FilePerms.from_path` | `path` | `str` | `StrOrBytesPath` | narrower |
| `fileutils.py:181` | `FilePerms.from_path` | return | `FilePerms` | `Self` | wider |
| `socketutils.py:287` | `BufferedSocket.recv_until` | `delimiter` | `bytes` | `ReadableBuffer` | narrower |
| `urlutils.py:282` | `unquote` | `encoding` | `Optional[str]` | `str` | wider |
| `urlutils.py:282` | `unquote` | `errors` | `Optional[str]` | `str` | wider |

The four former `different` places are now `open`: `OrderedMultiDict.addlist`’s `v` and the returns of `IndexedSet.__iter__`, `lstrip_iter` and `rstrip_iter`. The stubs leave the element type unspecified, and a `Generator` is an `Iterator`. Mypy still checks the definite parts for overlap, so `list[Any]` versus `dict` remains `different`.

Both `FilePerms` returns moved from `open` to `wider`. Called on a subclass, the factories return that subclass via `cls`. `Self` promises this; `FilePerms` alone does not.
