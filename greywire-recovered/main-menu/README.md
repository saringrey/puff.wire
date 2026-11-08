# Main menu polish

The current greyWIRE app is newer than the `peak-desktop/src` checkout. The recovered renderer and the existing Session redesign are the build inputs for this change.

Run `node greywire-recovered/session-redesign/build.cjs` from the workspace root. This rebuilds both presentation changes deterministically from the preserved original app archive, validates the runtime function boundaries, and parses the assembled renderer before writing output.

The build also restores the 12 music visual presets and their shared audio renderer from `music-presets/MusicPresets.js`, recovered from the newer `greyWIRE-AppleSilicon.zip` release. The preserved original archive predates that release; rebuilding from it without this module removes the music presets. Package with `node greywire-recovered/main-menu/package.cjs`, then check the active packaged entry point with `node greywire-recovered/music-presets/verify.cjs` before installing.

`MainMenu.jsx` replaces only the header (`T5`), Radix navigation (`P5`), and device overview (`Q5`). The original stores, Bluetooth commands, device illustration, telemetry widgets, shortcuts, welcome flow, and other tabs remain in the renderer. The disconnected overview displays placeholders instead of persisted simulator readings; connected widgets retain the original behavior. `menu.css` adds shell contrast, responsive spacing, focus indicators, and reduced-motion behavior.

The app is now named `puff.wire`. The rebuild applies its display name after matching the original renderer boundaries. `install.cjs` installs to `/Applications/puff.wire.app`, renames Electron helpers, preserves the bundle ID and existing settings, and saves the previous archive and plist in `before-puff-wire/`.
