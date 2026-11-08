# Monochrome grey.wire

Builds from the current installed app snapshot in `before-app.asar`, including its newer startup diagnostics and last-seen device state. The older `peak-desktop` checkout is not the build input.

Changes: monochrome presentation, provided GlyphTide ASCII plasma behind the existing cutout device artwork, subtle pointer warp, compact dashboard metrics, 64 shorter labels/descriptions, centered setup wordmark, distilled permission cards, required real device connection, white globe fragments with an outward release, and an iris/zoom launch into the controls. Optional alerts, music, and covers can be left off. Existing system permission requests remain handled by the app. Reduced motion is respected by plasma and launch effects.

The ASCII component lives in `components/ui/background-ascii-plasma.tsx`; presentation is in `IntroView.jsx` and `mono.css`. React, TypeScript and Tailwind are already part of this codebase. Build-time JSX compiles against the recovered renderer's existing React instance. New layout styles use explicit CSS because the recovered stylesheet cannot generate new Tailwind utilities.

- `node greywire-recovered/monochrome/build.cjs`: rebuild `app.asar` and `stage/`.
- `node greywire-recovered/monochrome/verify.cjs`: compare all existing function/class boundaries against the installed snapshot, allowing only intended setup, background, globe and heading changes plus exact copy replacements.
- Run `smoke.cjs` with the workspace Electron executable: isolated user profile, required-device failure and success stubs, all four setup steps, final reveal, plasma rendering, compact metrics, screenshots and renderer error collection. Test-only store exposure is appended only to a temporary copy under `/private/tmp`, never the packaged app. Does not connect hardware or request music/notification access.
- `node greywire-recovered/monochrome/install.cjs`: hash-guarded install to `/Applications/grey.wire.app`, integrity update and ad hoc signing verification. Automatically restores the original archive/plist if installation fails.

Hardware Bluetooth behavior uses the existing driver. UI verification uses a deterministic connection fixture and is not a real-device test. Original archive and plist are retained for rollback.

## Slim follow-up

The ASCII field now uses 68% layer opacity, a brighter luminance curve, and no stacked dark overlays. Display glyphs have explicit advances with word boundaries preserved. Setup gate columns and final labels use equal-width alignment.

The default dashboard is a 38px strip with charge level, chamber type, and lifetime dabs. Settings → Device → Detailed telemetry restores the original panels, including dock controls, contact/resistance diagnostics and usage history. The boolean `verboseTelemetry` persists in the existing settings store and defaults to false for new and existing profiles. `StatusStrip.jsx` contains this presentation and switch.

`before-slim-app.asar` and `before-slim-Info.plist` are the rollback point for this follow-up. The original pre-monochrome snapshot remains untouched. Smoke checks cover connected and offline compact views, the real settings switch, saved preference, verbose panel restoration, and complete setup flow using a test fixture.

## Heat-profile lighting

Lighting Studio now includes a heat-profile chooser and “Apply to heat profile”. Session includes “Customize lighting”, which opens Studio for the selected profile and loads its saved lighting. Saved assignments persist in the existing `peak.session.profileScenes` map. Legacy preset IDs remain compatible with the existing profile editor; newer assignments store a lighting configuration plus copies of the selected custom preset/timeline. The app activates this configuration for the profile session and restores the previous lighting on completion, including when an assignment changes during a session. Source permissions continue through existing audio/screen services.

`ProfileLighting.jsx` contains the chooser, shortcut helpers, snapshot and session lifecycle. `smoke-lighting.cjs` verifies the selected profile route, save/persistence, automatic activation/restoration, custom lighting, and unlink using an isolated fixture with no hardware writes. `before-lighting-app.asar` and `before-lighting-Info.plist` retain the prior installed slim build.
