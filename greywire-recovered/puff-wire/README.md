# puff.wire — product rename and identity — 2026-11-07

Built on a fresh capture of the installed app (`before-app.asar`, sha256
`2deaff0441ce1deb0836dfff5e9a2a544c0125b7f46f9b1c71d786b876727ed2`, the ui-typography
archive). Renames the product everywhere it is seen or identified, and replaces
`/Applications/grey.wire.app` with `/Applications/puff.wire.app`.

## What changed

- **Renderer copy and wordmarks.** All 17 dotted `grey.wire` occurrences in the
  entry (brand constant `ru`, the `Tr` pixel-title branch, intro header, setup
  dialog label, permission tiers, macOS permission/error copy, firmware copy,
  ClarityTitle canvas text and aria-label) become `puff.wire`; the stylesheet
  comment and `dist/index.html` title follow. Six dormant build variants shipped
  in the archive are brand-swept the same way. Internal ids are deliberately
  untouched: `greywire-intro`, `greywire:*` events, `__GREYWIRE_TEST_DRIVER__`,
  `greywire.intro` and `peak.*` storage keys.
- **Native identity.** `dist-electron/main.js` tray tooltip/menu and temp-art
  path, `firmwareUpdater.js` guard copy, `package.json` (`puffwire` /
  `puff.wire`). The userData migration loop still adopts the oldest existing
  folder (`Peak Desktop`), so settings, presets and finished setup carry over.
- **Bundle.** Executable, four helper bundles (dirs, binaries, executable /
  display names, identifiers `dev.puffwire.app.helper*`), main plist name /
  display name / executable / identifier `dev.puffwire.app`, usage descriptions
  and copyright. ASAR integrity recomputed; ad-hoc deep signed and verified.
- **Icon.** The stock Electron atom is replaced by the product's own pixel rig
  mark (bulb ring, neck, slotted base — same geometry as the menu-bar glyph),
  white on a near-black rounded tile: `icon-gen.cjs` → `puffwire.iconset` →
  `puffwire.icns`, installed as `Contents/Resources/puffwire.icns` and copied to
  `peak-desktop/build/icon.icns` (electron-builder's default mac icon path).
- **Repo.** `peak-desktop/package.json` name/appId, root lockfile name, AGENTS.md
  build context. Historical layers keep their original strings as archives.

## Files

- `build.cjs` — guarded string patches + dormant-variant sweep; repacks `app.asar`.
- `verify.cjs` — rename-only guard: pinned files equal an exact brand swap (or
  the pinned main/package edits), every other file byte-identical, archive
  equals stage, no dotted old brand left outside the history comment.
- `rename-test.cjs` — identity harness: window title, setup dialog label, intro
  and menu pixel wordmarks, permission copy, whole-DOM old-brand scan.
  Shots: `rename-gate.png`, `rename-device.png`, `rename-settings.png`.
- `smoke.cjs`, `smoke-lighting.cjs`, `polish-test.cjs`, `quality.cjs` + `probe.js`,
  `setup-narrow.cjs`, `setup-motion.cjs` — inherited ui-typography suites,
  unchanged.
- `icon-gen.cjs`, `puffwire.iconset/`, `puffwire.icns` — the app icon.
- `stage-bundle.cjs` — copies the installed bundle, renames executable/helpers/
  plists, swaps archive + icon, fixes integrity, signs, verifies.
- `install.cjs` — hash-guarded swap into `/Applications/puff.wire.app`, retires
  the old bundle to `rollback/grey.wire.app`, re-registers LaunchServices,
  launches and checks helpers; reverses the moves on any error.
- `before-app.asar`, `before-Info.plist` — pre-task capture. `baseline/` is its
  extraction; `uiclean-ref/` is the ui-clean archive extraction used only to
  identify what the installed app had gained since ui-clean.

## Commands

Build/verify/stage/install with **plain node** (under Electron these run in GUI
mode; a failing child verify then leaves a modal alert that never exits):

```
node build.cjs && node verify.cjs
node icon-gen.cjs && iconutil -c icns puffwire.iconset -o puffwire.icns
node stage-bundle.cjs
node install.cjs
```

Harnesses with the repo Electron, from this directory:

```
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron rename-test.cjs
```

(same invocation for `smoke`, `smoke-lighting`, `polish-test`, `setup-narrow`,
`setup-motion`, and `quality.cjs candidate`).

## Verification status

`verify.cjs`: 6,355 files byte-identical, 6 dormant variants brand-swap only,
archive matches stage. `rename-test.cjs` and all six inherited suites pass
(quality 18/18), no runtime errors. Staged bundle launched with renamed helpers
and the existing `Peak Desktop` userData; installed bundle re-verified
(`codesign --verify --deep --strict`), LaunchServices reports `puff.wire` /
`dev.puffwire.app`, main + GPU/network/renderer helpers running. Built archive
sha256 `8e73aca27cffce62e9d2dc14b4c9b0549cbbe4d202998621008b228629ac2979`.
Screen capture is unavailable to this shell (no screen-recording grant), so
native-window visuals were checked via the window list and harness renders
instead of a desktop screenshot.

## Rollback

Quit puff.wire, move `rollback/grey.wire.app` back to `/Applications`, remove
`/Applications/puff.wire.app`, and `lsregister -f` the restored bundle. The
rollback bundle is the untouched original, signature included.

## Notes for the next layer

- The bundle identifier changed, so macOS treats puff.wire as a new app for
  TCC: Bluetooth, screen/audio, microphone, notifications and Apple Events
  grants are asked again once, at first use. Setup completion and all settings
  survive because userData still resolves to `Peak Desktop`.
- Capture the installed archive again before any further change; this
  installer is one-time against its pre-task baseline.
- `greywire-recovered/puff-rename/` is an abandoned earlier capture (extraction
  only, no patches); it is not a layer and must not be installed.