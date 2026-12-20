# AGENTS.md

Night Typist adds type hints to legacy Python overnight. Tirion writes the hints, the Witness in
`witness/` proves only annotations changed, SonarQube gates the same commit.

## Layers

Dependencies point inwards only. The table is enforced by `apps/night-shift/test/architecture.test.ts`.

| Package                     | Path                   | May depend on                        |
| --------------------------- | ---------------------- | ------------------------------------ |
| `@night-typist/domain`      | `packages/domain`      | nothing, not even Node built-ins     |
| `@night-typist/application` | `packages/application` | `domain`; no Node built-ins          |
| `@night-typist/adapters`    | `packages/adapters`    | `application`, `domain`, Omega, Node |
| `@night-typist/night-shift` | `apps/night-shift`     | everything above, Omega, Node        |

## Commands

```bash
pnpm install --frozen-lockfile   # Node dependencies
pnpm check                       # Biome, tsc, Vitest with coverage
pnpm check:witness               # ruff, mypy, pytest with coverage
pnpm check:all                   # both
```

`pnpm check:witness` runs inside `witness/` against `uv.lock`; run `uv lock` there after changing
Python dependencies.

Run the Witness with
`uv run --project witness witness certify --repo <dir> --base <sha> --head <sha> --file <path>`
to decide whether a commit changed nothing but type annotations in one file.

After the shift, run
`uv run --project witness witness compare --repo <dir> --base <sha> --head <sha> --files 'boltons/*.py' --stubs <dir>`
for a second opinion. Keep the [hash-pinned stubs](docs/build-log/08-second-opinion.md) outside
the Witness environment.

## Code rules

- There is no build step. Node runs `.ts` files directly: `exports` point at `./src/index.ts`,
  relative imports keep the `.ts` extension.
- TypeScript is strict, `nodenext`, `noEmit`, `erasableSyntaxOnly`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax`.
- No enums, no parameter properties, no namespaces: only erasable syntax.
- `domain` and `application` may not import Node built-ins or use Node globals (`process`, `Buffer`,
  `__dirname`, `__filename`, `global`), and no import in any layer may reach another package by a
  relative path — use the package name.
- Biome formats with 2 spaces and a 100 column line width. Let it format; do not hand-format.
- Versions come from the `catalog:` in `pnpm-workspace.yaml`; pin exact versions only.
- Omega comes from `@future-agi/omega-core`. Never install from the `@omega` scope.
- Domain functions return discriminated unions (`{ ok: true, value } | { ok: false, error }`)
  instead of throwing across a boundary.

## Ways of working

- Tests first: write the failing test, then the code that satisfies it.
- Never weaken a check to make it pass. No skipped tests, no lowered thresholds, no
  `--no-verify`, no blanket exclusions in Biome, SonarQube or coverage.
- Do not commit generated files: `coverage/`, `witness/coverage.xml`, `.local/`.

- Before you hand in code, run `analyze_code_snippet` of the `sonarqube` MCP server on every file you
  changed, if that server is configured, and fix what it finds at the cause. The gate on the pull
  request uses the same rules.
