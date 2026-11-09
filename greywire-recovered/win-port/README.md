# win-port — Windows build, from Windows 10 LTSC onwards

Built 2026-11-08 on top of `release-grid`. `before-app.asar` is the installed release-grid
archive (`5f8b99d6…`); the layer's `app.asar` is `6e6dfe74…`, and that exact archive is what
ships in both the macOS app and the Windows build.

## Deliverable

`downloads/puff.wire-1.0.0-windows-x64.zip` (~165 MB). Extract anywhere and run
`puff.wire.exe`. Portable: no installer, no registry writes, settings land in Electron's
`userData` under `%APPDATA%`.

The zip is verified by re-extracting: every `.exe`/`.dll` reports PE machine `0x8664`
(AMD64), `resources/app.asar` matches the layer archive byte for byte, 55 locales present,
73 files. `resources/default_app.asar` is removed so only our app can be picked up.

## OS floor

Electron's own platform statement is **Windows 10 and up**, with `x64` and `arm64` binaries
and no 32-bit builds. Windows 10 LTSC (2015/2016/2019/2021) is Windows 10, so it is inside
that floor. This build is **x64 only**; Windows on ARM is a separate runtime
(`electron-v45.2.1-win32-arm64.zip`) that the same packager could target.

**Not bundled: the Visual C++ 2015–2022 x64 redistributable.** Electron's zip ships no
`vcruntime140.dll`/`msvcp140.dll`, so the target machine needs it. A stripped LTSC image may
not have it.

## What the port actually changed

Only `dist-electron/main.js` and three strings in the renderer:

- **Window frame.** `titleBarStyle: 'hiddenInset'` is a macOS style; on Windows it would have
  produced a frameless window with no way to close it. Windows now gets
  `titleBarStyle: 'hidden'` plus `titleBarOverlay` (native min/max/close, themed to the app).
  macOS options are unchanged, and `verify.cjs` proves that by evaluating the real
  BrowserWindow options literal on both platforms.
- **Tray.** `Tray.setTitle` only draws on macOS. Elsewhere the state moves into the tooltip.
- **Screen-share audio.** Loopback capture is macOS 13+, so it is requested only on darwin.
- **Copy.** Settings rail reads `System` instead of `Mac` on Windows, `Menu bar` becomes
  `System tray`, the Bluetooth permission note no longer says "macOS asks once", and the
  `Live Dock icon` toggle is hidden where it cannot do anything.

The layer is installed on macOS too, so the two builds share one archive rather than forking.
`verify.cjs` reports 770 renderer declarations unchanged and 6365 files byte-identical, and
the full `grid-test` behaviour harness passes on macOS after the patch.

## Known limits — read before shipping to anyone

- **No Windows machine ran this build.** Verification is static (PE machine fields, archive
  identity, resource completeness) plus the macOS-side behaviour harnesses and a unit test of
  the window options on both platforms. The first real Windows pass still has to happen.
- **Audio-reactive lighting is macOS-only right now.** On Windows the screen share is
  video-only, so album colours and screen sync can work but there is no system-audio capture.
  Getting system audio on Windows means letting Chromium show its own share picker
  (`useSystemPicker: true`), which is a UX change, not a flag flip.
- **Now playing** returns null off macOS (it is AppleScript), so album art has no source on
  Windows.
- **No code signing / SmartScreen reputation.** Expect an "unrecognized app" warning on first
  run.
- **Bluetooth is untested on Windows.** The custom chooser in `main.js`
  (`select-bluetooth-device`) is platform-independent code, but Windows 10's Web Bluetooth
  support depends on the machine's adapter and drivers.
- **Firmware updates** open Puffco's own site in a sandboxed window, which is cross-platform,
  but Puffco controls what that page supports on Windows.
- **LTSC N editions** ship without Media Foundation, which can break audio/video paths.
- Windows 10 left mainstream support in October 2025; LTSC servicing channels are the ones
  that still receive fixes.

## Files

| File | Purpose |
|---|---|
| `build.cjs` | Guarded patches to `main.js` and the renderer |
| `verify.cjs` | Parses `main.js`, evaluates window options on darwin and win32, diffs declarations |
| `package-win.cjs` | Assembles the runtime + the `--asar` archive (pinned by `--app-asar-sha256`), checks PE machine fields, zips; `--dry-run` validates inputs only |
| `grid-test.cjs` | The release-grid harness, run here to prove no renderer regression |
| `install.cjs` | Installs the platform-neutral archive on macOS |
