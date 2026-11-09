# sim-light-status — simulator Lighting Studio status

Built 2026-11-09 on top of the installed `win-port` layer. The pre-task archive was
captured fresh from `/Applications/puff.wire.app` and is byte-identical to win-port's
`app.asar`:

- `before-app.asar` — `6e6dfe74642e41dd69811429e5dfbbf85c115197a4f7b19db060538635af0608`
- `app.asar` — `a70fee7b8df31d4d0142ffd63cce35f8c1494c4ce8b6d2d7d576104a756f9703`

**Not installed.** The installed app and all tracked `win-port` files are untouched.

## Defect and fix

The Lighting Studio status reads the store's `lightStatus`. The hardware driver emits it
from `setLight`, `setProfileLight`, `streamLight` and `releaseLights`; the simulator
driver (`GwSimDriver`) had empty implementations for those methods and never called
`onLightStatus`. With the simulator connected, selecting Campfire animated the preview
but the status stayed on **“Waiting for the first light frame…”**.

This layer changes only `dist/assets/index-motion-a4d6bf46fd.js`:

- adds `GwSimDriver.lightOk(detail)` emitting the same `{ ok: true, detail, at }` shape
  the store already consumes;
- calls it from `setLight`, `setProfileLight` and `streamLight`.

No hardware driver, main process, preload, copy, layout or visual token changed.

## Verification

- Pre-fix harness (`baseline`): Campfire selected with preview style `ember`, but
  `lightStatus` was `null` and the status text remained
  `Waiting for the first light frame…`.
- Post-fix harness (`stage`): Campfire selected; status resolves to `Lighting live`.
- `verify.cjs`: 6,367 files; only the renderer entry differs from the captured archive;
  `dist-electron/main.js` is byte-identical; the candidate archive matches `stage`
  byte-for-byte.
- The status is simulator-preview truthfulness only; no real-device semantics changed.

Commands from the repository root:

```bash
node greywire-recovered/sim-light-status/build.cjs
node greywire-recovered/sim-light-status/verify.cjs
cd greywire-recovered/sim-light-status
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron sim-light-status.cjs baseline
ELECTRON_RUN_AS_NODE= ../../peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron sim-light-status.cjs stage
```

## Files

| File | Purpose |
|---|---|
| `build.cjs` | Copies `baseline/` to `stage/` and applies guarded simulator-driver patches |
| `verify.cjs` | Archive/hash/file-set checks and simulator-emission assertions |
| `sim-light-status.cjs` | Baseline-red / stage-green Lighting Studio harness |
| `install.cjs` | Guarded installer; not run by this task |
| `before-app.asar`, `before-Info.plist` | Fresh capture of the installed pre-task app |
| `baseline/` | Extracted installed archive |
| `stage/` | Patched candidate tree |
| `app.asar` | New candidate archive (not installed) |

## Rollback / limits

`install.cjs` refuses to overwrite unless the installed archive still matches
`before-app.asar`, updates the ASAR integrity hash, signs ad hoc, verifies, and restores
the archive/plist on failure. It was not run.

The simulator reports a successful light status because its preview is running; it does
not imply a physical Peak accepted a write. The same archive is platform-neutral, so a
future Windows build can be made through `win-port/package-win.cjs`, but no Windows
runtime was tested here.
