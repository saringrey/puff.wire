# free-rework — cage intro, gate, consolidated studio, 3-click setup — 2026-11-07

Built on a fresh capture of the installed puff.wire (`before-app.asar`, sha256
`cff4a095e554d8bbff90fb94cc690503c1d579a89ae170fe0d2d0747bb5d1526`, the code-font
archive).

## What changed

- **Intro cage.** The globe's fragments drop from ~260 to a 5×12 aligned lat/long
  grid (60 tall bars) so the rig reads as caged/chained rather than confetti, and
  the split `puff` / `wire` wordmark now sits behind the cage. Lightning arcs,
  sparks and the zap ring are white (`rgba(245,247,248,…)`) instead of purple.
- **Gate.** Lowercase bold "free / your / peak" headline on the left (Hanken
  Grotesk 800), a single press core in the dead centre, and "three clicks to
  freedom" on the right. The bottom-left sound toggle is removed. The centre core
  is a press-hold control: holding charges it (a conic fill driven by a live
  `--gw-charge` var) and white electricity builds until unlock. The hold core is a
  non-button element so the intro's own hold gesture recognises the press.
- **Three-click setup.** Tiers are now device access → audio reactivity → alerts →
  ready. The Bluetooth step is titled "Device access permission"; a merged Audio
  step grants music + album together ("Audio reactivity"). Setup panels are
  near-transparent glass with heavy backdrop blur. The ready screen shows a drawn
  check/dash per permission (granted vs not) and its "ready?" word uses the Code
  face.
- **Lighting Studio.** Eight categories collapse to three — Audio, Effects, Peak.
  Album art moves beside "Start listening" (right column of the Audio chapter) and
  is no longer its own category. Effects is one scrollable column of looks (Scenes,
  Autopilot, Make your own, Live pad, Screen sync) so the user scrolls effects, not
  categories.
- **Session sub-menu.** When Session is selected, its tools toolbar is relocated to
  a sub-menu strip between the main window and the bottom navigation.
- **Click-only sfx.** The orb hover no longer ticks; sound plays on click.

## Files

- `build.cjs` — guarded patches (cage geometry, white lightning, gate, hold core,
  charge var, tier array, audio grant, ready checks, sfx, LI registry, CSS inject)
  + runtime append.
- `Rework.jsx` — session sub-menu relocation observer.
- `rework.css` — gate/hold/glass/ready/studio/session styles; appended to the main
  stylesheet and the intro shadow style.
- `verify.cjs` — only `cj, MonoIntroView, gj, k1, MonoPermission, xj` + `LI` differ;
  everything else byte-identical; asserts lighting consolidated + lightning white.
- `rework-test.cjs` — behaviour harness (gate, charge, 3-click rail, glass, audio,
  ready checks, studio categories, album placement, session sub-menu). Shots
  `rework-*.png`.
- `smoke.cjs`, `setup-narrow.cjs`, `smoke-lighting.cjs`, `polish-test.cjs`,
  `quality.cjs`+`probe.js`, `setup-motion.cjs`, `sim-test.cjs` — inherited suites,
  updated for the new gate control, three-click setup, right-side freedom copy and
  3-category lighting rail.
- `install.cjs` — hash-guarded in-place swap with integrity + ad-hoc re-sign.

## Commands

```
node build.cjs && node verify.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron rework-test.cjs
node install.cjs
```

## Verification

`verify.cjs`: 754 declarations unchanged, 6,365 other files byte-identical.
`rework-test` + all inherited suites pass (quality 18/18); no runtime errors.
Gate/hold inspected at 1440×900. Installed archive sha256
`4157c3a855aa6f431035e521ee633343e38970444f549f555632de28cd17f48f`, matches the
tested build; `codesign --verify --deep --strict` passes; app relaunched.

## Rollback

Copy `before-app.asar` over `Contents/Resources/app.asar`, restore
`before-Info.plist`, re-sign ad-hoc.

## Notes for the next layer

- The hold core must stay a non-button element; the intro pointer handler ignores
  pointerdown on `<button>` targets, which is why a button never charges.
- The `system-ui … !important` rules from ui-typography still force `.font-mega`
  and `.mono-permission h2`; overriding them needs equal-or-higher specificity
  with `!important`.
- Capture the installed archive again before further changes.