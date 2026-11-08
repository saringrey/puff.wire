# code-font — Code face for the splash wordmark — 2026-11-07

Built on a fresh capture of the installed puff.wire (`before-app.asar`, sha256
`5fedbc893a3d0f8eb1f827d516d0e3818135b011d91bfa82a3e65ae682ca8af6`, the sim-cooldown
archive). The supplied `Code 1.ttf` is byte-identical to the already-bundled
`dist/assets/Code-BVqq9hAP.ttf`, so no new font binary ships.

## The defect fixed

The intro lives in a shadow root. The document-level `@font-face` / `--font-mega`
("GW Code") did not reach the split splash wordmark, so `.gw-split > span`
computed to `system-ui, -apple-system, sans-serif` — the splash brand was rendering
in the system sans, not the Code face. This layer injects an explicit
`@font-face { font-family: "Code" }` (pointing at the bundled Code ttf) plus
`.gw-split>span{font-family:"Code","GW Code",ui-monospace,monospace}` into BOTH the
main stylesheet and the intro shadow stylesheet, so the splash `puff` / `wire`
wordmark renders in the Code pixel face on either side of the model.

## Files

- `build.cjs` — appends the Code face + splash rule to the main css and injects the
  same into the shadow style via the `xj` anchor; reuses the bundled ttf.
- `verify.cjs` — only `xj` differs; all other declarations and archive files
  byte-identical; Code face + rule present and last in the cascade.
- `font-test.cjs` — RED on baseline (system sans), GREEN on stage (Code loaded and
  applied); shot `code-splash.png`.
- `install.cjs` — hash-guarded in-place archive swap, integrity + ad-hoc re-sign,
  rollback; run with plain `node`.

## Commands

```
node build.cjs && node verify.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron font-test.cjs stage
node install.cjs
```

## Verification

`verify.cjs`: 759 declarations unchanged (only `xj`), 6,365 other files
byte-identical. `font-test` GREEN; `document.fonts.check('16px "Code"')` true and
computed family `Code, "GW Code", ui-monospace, monospace`. Splash inspected at
1440×900 (`code-splash.png`): pixel Code wordmark clears the model. Installed
archive sha256 `cff4a095e554d8bbff90fb94cc690503c1d579a89ae170fe0d2d0747bb5d1526`,
matches the tested build; `codesign --verify --deep --strict` passes; app relaunched.

## Rollback

Copy `before-app.asar` over `Contents/Resources/app.asar`, restore
`before-Info.plist`, re-sign ad-hoc.