# Morning report of night 1, rebuilt

The crew wrote `../report.md` itself at 00:59:17. This folder is built later from the same files with the
morning report of `main` at d94bfd4, after the shift:

```bash
node apps/night-shift/src/cli.ts report --shift night-1 --config shifts/night-1.json
```

Do not run it here: it writes over `../report.md`, the crew's original. It also needs the private state of the shift (`.local/night-1`) and the library clones, which are not
in this repository. From a plain clone it finds less: 9 decisions instead of 15, and tests seen for 354 functions instead of 600.

Links to the night's files were rewritten from `certificates/…` to `../certificates/…` so they work from this folder; nothing else was changed.

`report.html` is the same report with a new layout: open it in a browser to replay the night. The facts, the choices and the sentences come from
the crew's report code (`snapshot`, `enrichReport` and `renderMorning` of `main` at 7fea189), run on the same files; the headings, the short captions and the
layout were added on 21 December. A script checked that the key numbers and sentences of the page also stand in `report.md`. The layout is not part of the crew's
code: a new shift still writes the older one. `report.png` is a picture of the whole page, `preview.png` of its top.

`second-opinion/` compares the new hints with published stubs (types-cachetools 7.0.0.20260713, types-jmespath 1.1.0.20260724,
sortedcontainers-stubs 2.4.3, types-boltons 26.2.0.20261218) that the crew never saw. The first night stored its plan in an older
format, so `witness compare` was run directly, from the base of each library's first batch to the fork's head at the end of the shift.
