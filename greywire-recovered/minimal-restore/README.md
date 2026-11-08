# Restore the minimal presentation on the current app

This patch starts with the installed November 6 app captured in `before-app.asar`. It does not roll the app back to the older monochrome archive.

Retained from the current app: chapter navigation and all chapter bodies in Lighting Studio and Settings, the lightning discharge stage/FX canvas and depth rendering, the current device/Bluetooth services, music tools, firmware tools, and settings. Verification compares existing functions/classes against this snapshot; the lightning stage is required to match exactly.

Restored from the approved minimal design: bright monochrome ASCII plasma, centered wordmark, compact setup cards, required device connection, Free your Peak / Four to freedom / Ready? wording, explicit glyph spacing and intact word wrapping, 38px telemetry strip, persisted detailed-telemetry switch, and heat-profile lighting assignment plus the Session shortcut. Chapter headings now use one concise label; supporting hints are available on hover instead of repeating below every heading/control. Existing actions and chapter bodies remain present. Longer nonessential copy is condensed by exact string substitutions.

Build: `node greywire-recovered/minimal-restore/build.cjs`.
Verify: `node greywire-recovered/minimal-restore/verify.cjs`.
UI checks: run `smoke.cjs` and `smoke-lighting.cjs` with the workspace Electron executable. Tests use temporary copies and isolated profiles; no production test hooks, real-device connections or hardware writes.
Install: `node greywire-recovered/minimal-restore/install.cjs`. The installer checks the current archive hash, updates ASAR integrity, verifies signing, and retains the previous archive/plist for rollback.

Shared presentation sources remain in `../monochrome/`. This restore build adapts those components to the current renderer bindings, preserving the latest implementation behind them. Build-time boundary checks fail if a future renderer differs; rebase these presentation changes onto a fresh snapshot rather than overwriting an updated app.
