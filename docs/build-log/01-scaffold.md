# 01 · Scaffold

Brief written by Claude Code, implemented by Tirion.

## Goal

Create the skeleton of Night Typist: a pnpm workspace with four layers whose boundaries are enforced by tooling, and an
empty Python project for the verifier. No product features yet.

## Context

Night Typist is a crew of Omega agents that adds type hints to legacy Python overnight. Tirion writes every hint, a
deterministic Witness proves that only annotations changed, and nothing merges until SonarQube passes the same commit.

Dependencies point inwards only:

| Package | Path | May depend on |
|---|---|---|
| `@night-typist/domain` | `packages/domain` | nothing, not even Node built-ins |
| `@night-typist/application` | `packages/application` | `domain`; no Node built-ins |
| `@night-typist/adapters` | `packages/adapters` | `application`, `domain`, Omega, Node |
| `@night-typist/night-shift` | `apps/night-shift` | everything above, Omega, Node |

## Requirements

1. Versions, pinned exactly: Node 26 (`engines.node` `>=26`, `.node-version` `26`), `packageManager` `pnpm@12.30.1`,
   typescript 7.1.2, @types/node 26.6.12, vitest and @vitest/coverage-v8 5.1.2, @biomejs/biome 2.6.11, zod 4.6.7,
   @future-agi/omega-core 1.8.3. Use the pnpm `catalog:` for shared versions. The root package has dev tools only, so a
   layer can never resolve an undeclared runtime dependency through the root.
2. pnpm settings live in `pnpm-workspace.yaml`. Include `minimumReleaseAgeExclude: ['@future-agi/*']` with a comment:
   pnpm 12 holds back versions younger than a day, and Omega is released several times a day. Do not relax it for
   anything else. Never install from the `@omega` scope.
3. There is no build step. Node runs `.ts` files directly, so `package.json` `exports` point at `./src/index.ts`,
   relative imports carry the `.ts` extension, and `tsconfig` uses `strict`, `noEmit`, `erasableSyntaxOnly`,
   `allowImportingTsExtensions`, `verbatimModuleSyntax`, `module` and `moduleResolution` `nodenext`,
   `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. No enums, no parameter properties, no namespaces.
4. Biome does linting and formatting (2 spaces, line width 100). Node built-in imports are an error in `domain` and
   `application`.
5. Give `domain` one small real thing so there is something to test: `EffectKey`, an idempotency key for external
   actions. `effectKey({ batchId, baseSha, action })` with action `push | open_pr | merge` returns
   `nt/<batchId>@<first 12 characters of baseSha>/<action>`. It rejects an empty batch id, whitespace or `@` in it, and
   a base SHA that is not 40 lowercase hex characters. Return a discriminated union
   (`{ ok: true, value } | { ok: false, error }`) instead of throwing.
6. `application`, `adapters` and `night-shift` export nothing yet except a typed placeholder that compiles.
7. An architecture test in `apps/night-shift/test/architecture.test.ts` that proves the boundaries:
   - importing `@future-agi/omega-core` from inside `packages/domain` fails to resolve;
   - a file in `packages/domain` that imports `node:fs` fails the Biome check. Write the probe file to a temporary place
     that Biome treats like `packages/domain/src`, and always remove it.
   - each package's `dependencies` contain only what the table allows.
8. `witness/`: a uv project for Python 3.14 (`requires-python = ">=3.14,<3.15"`), package `witness` under `witness/src`,
   with pytest 9.2.0, pytest-cov 7.1.0, ruff 0.17.8 and mypy 2.5.0 (strict) as dev dependencies, typeguard 4.7.0 as a
   dependency, and one trivial test. Commit `uv.lock`.
9. Root scripts: `check` runs Biome, the type check and Vitest with coverage (lcov in `coverage/lcov.info`);
   `check:witness` runs ruff, mypy and pytest with coverage XML in `witness/coverage.xml`; `check:all` runs both.
10. `.github/workflows/ci.yml` on pushes to `main` and on pull requests: checkout with full history, pnpm, Node from
    `.node-version`, uv, frozen lockfiles, `pnpm check:all`, then `SonarSource/sonarqube-scan-action` v9. Pin actions by
    major tag: actions/checkout v7, actions/setup-node v7, pnpm/action-setup v6, astral-sh/setup-uv v10. Run the Sonar
    step only when the `SONAR_TOKEN` secret is present, and print a clear notice when it is skipped.
    Give the workflow read-only `contents` permission.
11. `sonar-project.properties`: organization `wertyk`, project key `Wertyk_night-typist`, sources `packages,apps,witness/src`,
    tests in the `test` and `tests` folders, both coverage reports, Python version 3.14. Never exclude product code from
    analysis or coverage.
12. `AGENTS.md`: layer rules, commands, the code rules from point 3, "tests first", and "never weaken a check to make it
    pass". Keep it under 60 lines.
13. `.gitignore` covers `node_modules`, coverage output, Python caches and virtualenvs, `.env`, `.local/` (private
    checkpoints and databases). `.env.example` lists `GITHUB_TOKEN`, `SONAR_TOKEN`, `OLLAMA_HOST` with one-line comments
    and no values.

## Done when

`pnpm install --frozen-lockfile && pnpm check:all` passes, and `git status` shows no generated files.
Do not commit, push or edit `LICENSE`. Finish with a short list of decisions you made that this brief did not settle.
