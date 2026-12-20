export const pageStyles = `
:root { color-scheme:light dark; --paper:#fcfaf4; --ink:#192d31; --muted:#526368; --link:#006759; --rule:#cccfc2; --accent:#9d4514 }
@media (prefers-color-scheme: dark) {
  :root { --paper:#122022; --ink:#f4efe4; --muted:#b1c1c0; --link:#86dac2; --rule:#435352; --accent:#ffb987 }
}
* { box-sizing:border-box }
body { margin:0; color:var(--ink); background:var(--paper); font:16px/1.48 system-ui,sans-serif; font-variant-numeric:tabular-nums; overflow-wrap:anywhere }
main { max-width:66rem; margin:auto; padding:3rem 2rem }
header { border-top:4px solid; padding:.7rem 0 1.5rem }
header > div { display:flex; justify-content:space-between; color:var(--accent); text-transform:uppercase; font: bold .82em/1.3 ui-monospace,monospace; letter-spacing:.12em }
header span { color:var(--muted) }
h1,h2 { font-family:Georgia,serif; text-wrap:balance }
h1 { font-size:2.6rem; line-height:1.07; letter-spacing:-.03em; margin:.6em 0 .4em; max-width:36ch }
@supports (font-size:clamp(2rem,4.2vw,3rem)) { h1 { font-size:clamp(2rem,4.2vw,3rem) } }
h2 { font-size:1.3em; line-height:1.2; margin:0; color:var(--accent) }
p { margin:0 } p+p { margin-top:.5em }
header p:not(.note),section:has(table) p,footer { color:var(--muted); font-size:.88em }
.note { border-left:3px solid var(--accent); margin:1.5em 0 0; padding-left:1em; font:1.16em/1.45 Georgia,serif }
.note small { display:inline-block; margin-left:.5em; color:var(--muted); font: .73em system-ui,sans-serif }
section { border-top:1px solid var(--rule); padding:1.15em 0; display:grid; grid-template-columns:22% minmax(0,1fr); gap:1.25em }
footer { border-top:3px double var(--rule); padding-top:1em }
a { color:var(--link); text-underline-offset:.18em; text-decoration-thickness:1px }
a:hover { text-decoration-thickness:2px }
code { font: .9em ui-monospace,monospace }
figure { margin:1.3em 0 -.5em; border-top:1px solid var(--rule) }
figcaption { display:flex; align-items:baseline; flex-wrap:wrap; gap:.3em; justify-content:space-between; font-size:.82em; margin:.8em 0 1em }
figcaption a { font-weight:600 }
.strip { overflow-x:auto }
svg { display:block; width:100%; min-width:40rem; font:15px ui-monospace,monospace; text-anchor:middle; fill:var(--muted) }
.hour,.rail,.span { stroke:var(--rule); fill:none }
.hour { stroke-dasharray:3 3 }
.rail { stroke-width:5 }
.span { stroke:var(--muted) }
.merged { stroke:var(--link); stroke-width:1.8 }
.waiting,.restart { fill:var(--accent) }
.crash,.outage { fill:none; stroke:var(--accent); stroke-width:3 }
table { border-collapse:collapse; width:100%; text-align:right; margin-top:.7em; font-size:.94em }
th,td { padding:.28em .45em; border-bottom:1px solid var(--rule) }
th { font-weight:600; color:var(--muted) }
th:first-child,td:first-child { text-align:left; padding-left:0 }
@media screen and (max-width:740px) {
  main { padding:1.3em 1em }
  section { display:block } h2 { margin-bottom:.45em }
  table { font-size:clamp(11px,3vw,15px) } th,td { padding:.35em .16em }
}
@page { size: A4; margin:10mm 11mm }
@media print {
  :root { color-scheme:light; --paper:white; --ink:black; --muted:#333; --rule:#999; --accent:#64310c; --link:#174f49 }
  body { font-size:9.25pt; line-height:1.22 }
  main { padding:0; max-width:none }
  header { padding:.4em 0 .55em }
  h1 { font-size:20pt; max-width:none; margin:.28em 0 }
  h2 { font-size:1.15em }
  .note { font-size:1.09em; line-height:1.25; margin-top:.6em }
  figure { margin:.6em 0 0 }
  figcaption { margin:.4em 0 }
  svg { min-width:0; font-size:16px }
  .strip { overflow:visible }
  section { padding:.5em 0; gap:.9em; grid-template-columns:17% minmax(0,1fr) }
  footer { padding-top:.45em }
  p+p { margin-top:.25em }
  th,td { padding:.2em .35em }
}`;
