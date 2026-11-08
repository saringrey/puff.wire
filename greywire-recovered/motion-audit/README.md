# Animation audit and current app build

This is the current presentation layer for grey.wire. It starts with the installed app captured on 2026-11-06, including the minimal UI restoration and the newer Studio, Settings, lightning, photo-depth and profile-lighting features. `peak-desktop/src` is older than this renderer.

Read [AUDIT.md](AUDIT.md) for findings, measurements and test scope.

## Files

- `before-app.asar`, `before-Info.plist`: exact rollback baseline. Archive SHA-256: `4482fa41c0565bfc0cf7ac233ff03274d632f285a73cc6ba8c98e5cd5bc729a2`.
- `build.cjs`: guarded function-boundary patches against that baseline; produces `stage/` and `app.asar`.
- `MotionRuntime.jsx`: readable typography, numeric interpolation, measured indicators, single-body chapter navigation and live motion policy.
- `background-ascii-plasma.tsx`: cached glyph atlas, incremental canvas painting, adaptive cadence and lifecycle handling. Existing field functions/constants come from the captured renderer.
- `motion.css`: timing, entrance, microinteraction and reduced-motion rules, also injected into the setup shadow root.
- `verify.cjs`: compares all existing top-level functions/classes and native Electron files against the baseline; checks preserved UI/features and absence of test instrumentation.
- `install.cjs`: refuses to overwrite an app that changed since capture, verifies the candidate, quits grey.wire, updates ASAR integrity, signs, verifies and rolls back on error.

## Build and verify

From the repository root:

```sh
node greywire-recovered/motion-audit/build.cjs
node greywire-recovered/motion-audit/verify.cjs
```

Run each harness separately with the repository's Electron binary; every harness extracts its own temporary app and uses isolated test data and a device fixture:

```sh
ELECTRON_RUN_AS_NODE= peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron greywire-recovered/motion-audit/quality.cjs candidate
ELECTRON_RUN_AS_NODE= peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron greywire-recovered/motion-audit/setup-motion.cjs
ELECTRON_RUN_AS_NODE= peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron greywire-recovered/motion-audit/smoke.cjs
ELECTRON_RUN_AS_NODE= peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron greywire-recovered/motion-audit/smoke-lighting.cjs
```

For before/after profiling, run `audit.cjs baseline` then `audit.cjs candidate` with that same Electron invocation, without concurrent Electron test runs. `probe.js` is test instrumentation only and is not packaged. JSON reports and screenshots are saved beside the scripts.

Installation requires permission to update `/Applications`. `node greywire-recovered/motion-audit/install.cjs` is a one-time guarded install against this baseline. For future work, capture the newly installed archive/plist first and adapt the baseline guard; do not bypass it or reinstall an older layer. Preserve the rollback files.
