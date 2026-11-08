# Lighting Studio and Settings consolidation

Presentation changes for the current puff.wire renderer. `StudioSettings.jsx` replaces only `iT` (Lighting Studio shell) and `KT` (Settings shell).

Lighting keeps all ten sources in a native, keyboard-accessible grouped chooser. The preview, brightness and output status remain visible. Crossfade, sleep timer and all desk-art controls are grouped under “Timing & desk art.” Each source uses its existing editor and lifecycle, including hardware handoff and stopping audio/screen capture when leaving those sources.

Settings keeps its seven original panels across five categories: Device & battery, Appearance, Sounds, Mac, and Apple Watch bridge. Panels stay mounted while hidden to retain input state, file selections and feedback.

Build and check from the workspace root:

```sh
node greywire-recovered/session-redesign/build.cjs
node greywire-recovered/studio-settings/verify.cjs
peak-desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron greywire-recovered/studio-settings/smoke.cjs
node greywire-recovered/main-menu/package.cjs
node greywire-recovered/music-presets/verify.cjs
```

The smoke check uses a separate temporary profile and desktop bridge stub, opens all sources/categories, checks 12 music presets, utility reachability, retained settings DOM state, runtime errors, and horizontal overflow at 1280×820 and 1000×720. It does not connect to hardware or request capture permissions. `lighting.png` and `settings.png` show the rendered layout.

Before installation, function comparison against the installed app confirmed that only `iT` and `KT` changed. The parity check also verifies that 18 editor/settings/utility components remain identical to the recovered originals (with the previously restored music picker).
