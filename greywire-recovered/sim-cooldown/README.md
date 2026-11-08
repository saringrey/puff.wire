# sim-cooldown — browsable setup, simulator, battery + cooldown safeguards — 2026-11-07

Built on a fresh capture of the installed puff.wire (`before-app.asar`, sha256
`8e73aca27cffce62e9d2dc14b4c9b0549cbbe4d202998621008b228629ac2979`). Adds the
approved splash/setup rework, a safe in-memory simulator, and battery/cooldown
safeguards. Supersedes nothing visually beyond the listed surfaces; the
monochrome + selected-profile-accent presentation is retained.

## What changed

- **Splash wordmark.** The single centered `puff.wire` behind the model is split
  into `puff` (left) and `wire` (right) with clearance for the rig, so the model
  no longer cuts the lettering. The top-center header wordmark is removed (the
  drag region is kept).
- **Freedom copy.** Now reads "four clicks to freedom" and sits on the left,
  below the `puff` wordmark so the two never overlap. The scroll cue is shortened
  to "Scroll" (arrow retained).
- **Browsable setup.** Every tier is reachable by wheel/keys/rail without a
  connected device. The Bluetooth tier offers **Connect**, **Connect later**,
  and **Try simulator**; a failed Connect no longer traps the user.
- **Simulator.** A renderer-local `GwSimDriver` (kind `mock`) selected through the
  existing driver factory only while simulator mode is on. It streams plausible
  telemetry, heats/cools, boosts and edits profiles entirely in memory; it never
  opens Bluetooth or writes to hardware. A fixed chip labels the mode, exposes a
  battery selector (82/50/15/5) for exercising warnings, and an Exit that
  disconnects and returns to real-hardware mode.
- **Low-battery warning.** Settings → Battery gains a toggle (default on) and a
  threshold (default 20%). Below it, the first heat/boost/swab is held with a
  notice + notification; pressing again within 10s proceeds ("heat anyway").
- **Cooldown reminder.** Settings → Notifications gains a toggle (default on) and
  delay (default 60s). After a session ends while still connected, a one-shot
  reminder fires; it is cancelled by reheating or disconnecting and is explicitly
  worded as *not* a safe-to-touch signal.

## Files

- `Sim.jsx` — simulator driver, mode chip, battery gate, cooldown scheduler,
  settings defaults; appended to the entry by the build.
- `sim.css` — split wordmark, left freedom copy, simulator chip, wrapping
  permission actions; appended to the main stylesheet and the setup shadow style.
- `build.cjs` — guarded string patches (intro, permission tier, navigation clamp,
  driver factory, Battery/Notifications chapters, CSS injection) + runtime append.
- `verify.cjs` — only `MonoIntroView, MonoPermission, gg, gj, E3, b5, C5, xj`
  differ; every other declaration and all other archive files byte-identical.
- `sim-test.cjs` — behavior harness (RED against `baseline`, GREEN against
  `stage`): header removal, split clearance, left copy, short cue, free tiers,
  browse/sim options, simulator connect/label, battery gate + confirm, cooldown,
  clean exit. Shots `stage-splash.png`, `stage-failure.png`.
- `smoke.cjs`, `setup-narrow.cjs` — inherited suites updated for the new
  Bluetooth tier (browse/sim options, Connect later advances); `smoke-lighting`,
  `polish-test`, `quality` + `probe.js`, `setup-motion` unchanged.
- `install.cjs` — hash-guarded in-place archive swap with integrity + ad-hoc
  re-sign and rollback; run with plain `node`.

## Commands

```
node build.cjs && node verify.cjs
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron sim-test.cjs stage
node install.cjs
```

## Verification

`verify.cjs`: 745 declarations unchanged, 6,365 other archive files byte-identical.
`sim-test.cjs` RED on baseline, GREEN on stage. Inherited suites all pass against
this stage: `smoke`, `setup-narrow` (updated for the browsable Bluetooth tier),
`smoke-lighting`, `polish-test`, `setup-motion`, and `quality` 18/18; no runtime
errors. Impeccable detector on `sim.css` + `Sim.jsx`: no findings. Splash inspected
at 1440×900 (`stage-splash.png`): split wordmark clears the model, freedom copy
lower-left, short scroll cue, no top-center wordmark. Installed archive sha256
`5fedbc893a3d0f8eb1f827d516d0e3818135b011d91bfa82a3e65ae682ca8af6`, matches the
tested build; `codesign --verify --deep --strict` passes; app relaunched with
helpers. Not verified: physical Bluetooth/heating against real hardware.

## Rollback

Copy `before-app.asar` over `Contents/Resources/app.asar`, restore
`before-Info.plist`, re-sign ad-hoc (`codesign --force --deep --sign -`).

## Notes for the next layer

- Simulator mode is intentionally non-persistent and renderer-local; it must never
  be selected for real hardware. The factory still honours
  `__GREYWIRE_TEST_DRIVER__` first for harnesses.
- The cooldown reminder is time-based, not temperature-confirmed; do not reword it
  as a safety guarantee.
- Capture the installed archive again before further changes; this installer is
  one-time against its pre-task baseline.