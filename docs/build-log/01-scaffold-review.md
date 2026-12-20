# 01 · Scaffold, review round

Review by Claude Code of Tirion's first version. Fixes by Tirion.

All checks passed, but probing the boundaries by hand found ways around them. Each probe was a file in
`packages/domain/src`:

| Probe | Expected | Got |
|---|---|---|
| `import ... from "node:fs"` | rejected | rejected |
| `import ... from "fs"` | rejected | **passed with a warning** |
| `import ... from "../../adapters/src/index.ts"` | rejected | **passed** |
| `process.env` | rejected | **passed** |

## Fix

1. All four probes must fail `pnpm check:biome`, in `domain` and in `application`. No package may reach into another
   package through a relative path, in any layer. Write the failing tests first: one parameterised test with every probe,
   for both packages, plus a control file with clean code that must pass, so the test cannot succeed for the wrong reason.
   Other Node globals (`Buffer`, `__dirname`, `global`) count as `process` does. Also cover a relative import from
   `packages/adapters` into `apps/night-shift`.
2. `sonar-project.properties`: test files live under folders listed in both `sonar.sources` and `sonar.tests`, so the
   scanner would index them twice and fail. Exclude test files from sources only. Product code must stay included.
3. The placeholders in `application`, `adapters` and `night-shift` contain untested runtime code and drag coverage to
   73%. Make them type-only.
4. `.env.example` recommends the `repo` scope for `GITHUB_TOKEN`. The crew must hold the least it needs: a fine-grained
   token for the fork it works on, with read and write access to contents and pull requests. Say that instead.
   For `OLLAMA_HOST`, mention the default `http://localhost:11434`.
5. README: add "How this is built", listing every AI tool honestly. Tirion is the main tool and writes all the code. Claude
   Code writes the briefs in `docs/build-log`, reviews and tests the result. Models run through Ollama
   (`deepseek-v4.1-flash:cloud`). Keep it to a few lines and link to `docs/build-log`.

## Done when

`pnpm check:all` passes and no probe file is left behind. Do not commit. Do not weaken any existing check.

## Second look

`sonar.sources` and `sonar.tests` take plain paths only: the Sonar documentation says "Wildcard patterns are not allowed".
The scan would have failed on `packages/*/src`. Use `packages,apps,witness/src` for sources with
`sonar.exclusions=**/test/**,**/tests/**`, and `packages,apps,witness/tests` for tests with
`sonar.test.inclusions=**/test/**,**/tests/**`. Every listed path must exist.

## Third look: CI

The first CI run failed before any check: the brief asked for `astral-sh/setup-uv@v10`, and that tag does not exist. The
brief was wrong. Pin every action to a full commit SHA, with the version in a trailing comment:

```
actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
astral-sh/setup-uv@36300bab3f61b84e19f32b6bd26b7897f3c7e951 # v10.4.2
SonarSource/sonarqube-scan-action@df8fcbf68e4d0aa897a60b23717c13dec6bfe079 # v9.0.0
```

## Fourth look: SonarQube without a stored token

The SonarQube organization now has secretless analysis turned on, so CI does not need a `SONAR_TOKEN` secret. Change
`.github/workflows/ci.yml`:

- add `id-token: write` to the job's permissions and keep `contents: read`; nothing else;
- right before the scan, add a step that uses
  `SonarSource/sonarqube-auth-action@b372e2c2930aadfcc4f4399446da1e12772709ad # v1.2.0`;
- remove every mention of `secrets.SONAR_TOKEN`, the `env` block that carried it, and the "skipped" notice: the scan always
  runs, and a failing scan fails the job;
- pass `-Dsonar.qualitygate.wait=true` to the scan, so a red quality gate fails CI.

Remove `SONAR_TOKEN` from `.env.example`: the crew reads the gate of public projects without a token.
