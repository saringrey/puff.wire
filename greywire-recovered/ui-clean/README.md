# ui-clean — white, black, and the selected light only

Built on a fresh capture of the installed app (`before-app.asar`,
sha256 `bc0b600f54d4e7d565fa8ece3cffe010073fe994e5025c1a1de2e9e311c5d640`), after the
clarity layer. Supersedes clarity's cyan launch tint and semantic green/amber;
keeps every behavior clarity and motion-audit verified.

## What changed

- **One chromatic accent.** The selected lighting profile supplies the only
  non-neutral color: preset swatch, custom color, show track, audio mid, or pad
  color, lifted toward white until it reads 4.5:1 on black (`gwReadable`).
  Published as `--gw-accent` / `--color-accent` on the root and the intro host,
  refreshed through a `qe.subscribe`, and routed through the existing choke
  points (`X3`, `vM`, `lh`, `Pf`) so status, dial, session selection, launch edge
  and profile fallbacks all follow the live profile. Chrome, plasma, numerals
  and idle dots stay white/black/neutral.
- **Welcome gate.** `FREE / YOUR / PEAK` as three stacked lines on one axis with
  the Start orb below; display word spaces restored (`word-spacing:normal`).
- **First setup screen.** The scroll tier carries a drawn SVG down arrow under
  "Scroll to begin", anchored above the step rail (`.mono-scroll-cue`,
  `bottom:96px`) with a bounded nudge loop; reduced-motion safe.
- **Launch hover.** One authored moment: 2px lift, accent sheen sweep across the
  well, faster edge travel; press settles back. Reduced motion keeps the lift
  and drops the sweep.
- **Readability fixes.** Solid white temperature numerals (the rolling numeral
  span inherits `color` inline but not `-webkit-text-fill-color`, so the fill is
  set explicitly on `.menu-temperature>span:first-child`); selected session card
  border/dot read the live accent var instead of a render-time inline literal;
  panels stop leaking the plasma through their rows.

## Files

- `Clean.jsx` — accent derivation/publication + `ScrollArrow`, appended to the
  entry by the build (esbuild, `R.createElement` factory).
- `clean.css` — final cascade layer, appended to the main stylesheet and to the
  intro shadow style after clarity's injected string.
- `build.cjs` — function-boundary patches (TypeScript AST) + runtime/CSS append;
  repacks `app.asar`. Only `GlyphTide, MonoIntroView, lh, Pf, X3, vM, q3, xj`
  differ from baseline.
- `verify.cjs` — structural guard: every other top-level declaration and all
  native `dist-electron` files byte-identical; markers retained; clean.css last.
- `clean-test.cjs` — behavior harness: gate stack, arrow placement/animation,
  palette publication, hover lift+sheen via real mouse events, session accent,
  live profile switch (night-field → sunset). Shots: `clean-*.png`.
- `smoke.cjs`, `smoke-lighting.cjs`, `clarity-test.cjs` — inherited suites, run
  unchanged against this layer's stage (setup gating, 38px strip, verbose
  telemetry persistence, heat-profile lighting link, launch wiring, idle wake,
  pixel title, offline copy).
- `audit.cjs` + `audit-*.png` — pre-change captures the cleanup was judged against.
- `install.cjs` — hash-guarded install with rollback (see below).

## Commands

Run from this directory; harnesses need the repo's Electron as node:

```
node build.cjs && node verify.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron clean-test.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron smoke.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron smoke-lighting.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron clarity-test.cjs
```

Install (only with the user's go-ahead; quits the app, swaps the archive, fixes
ASAR integrity, re-signs ad-hoc, verifies; rolls back archive+plist on any error):

```
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron install.cjs
```

Rollback afterwards: copy `before-app.asar` over `Contents/Resources/app.asar`,
restore `before-Info.plist`, re-sign ad-hoc.

## Verification status

`verify.cjs`: 738 existing functions/classes and 3 native files unchanged.
`clean-test.cjs`, `smoke.cjs`, `smoke-lighting.cjs`, `clarity-test.cjs`: all pass,
no runtime errors. Impeccable detector on `clean.css` + `Clean.jsx`: no findings.
Built archive sha256 `3facd60b8007c3adc2bc17aa9d269a26c3ffda5e3f07a1e5e4f6206442bfc3ff`.

## Notes for the next layer

- This Chromium serializes computed `word-spacing:normal` as `0px`; assert
  against both, never against the keyword alone.
- The shipped CSS only contains utilities generated at original build time.
  New class names in patched JSX (e.g. a different `bottom-*`) silently do
  nothing — position new elements with explicit rules in `clean.css`.
- `gwAccentValue` must stay `var`: patched choke points execute during module
  init, before the appended runtime block evaluates.