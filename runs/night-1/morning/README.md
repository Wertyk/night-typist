# Morning report of night 1, rebuilt

The crew wrote `../report.md` itself at 00:59:17. This folder is built later from the same files with the
morning report of `main` at d94bfd4, after the shift:

```bash
node apps/night-shift/src/cli.ts report --shift night-1 --config shifts/night-1.json
```

Links to the night's files were rewritten from `certificates/…` to `../certificates/…` so they work from this folder; nothing else was changed.

`second-opinion/` compares the new hints with published stubs (types-cachetools 7.0.0.20260713, types-jmespath 1.1.0.20260724,
sortedcontainers-stubs 2.4.3, types-boltons 26.2.0.20261218) that the crew never saw. The first night stored its plan in an older
format, so `witness compare` was run directly, from the base of each library's first batch to the fork's head at the end of the shift.
