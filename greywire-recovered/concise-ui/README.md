# Concise UI and setup replay

Built from the installed grey.wire archive captured in `before-app.asar`, preserving the current branding, typography, rig rendering and feature implementations.

- Home: “Ready.”, a short wake/connect instruction, and Connect. Removed redundant offline explanatory paragraphs.
- Shortened 68 copy occurrences across lighting, sessions, settings, firmware and setup. Kept meaningful control instructions, permissions, failure information and attribution.
- Merged the Lighting Studio / Settings consolidation into this newer renderer. All ten sources and 12 music presets remain. Settings categories retain mounted state.
- Settings → Mac → Replay setup starts the full existing setup flow again. Keyboard isolation rearms when replay begins.

`node greywire-recovered/concise-ui/build.cjs` rebuilds from the preserved current archive. `verify.cjs` checks that 620 existing functions remain identical apart from approved string changes. Only the home heading and two presentation shells change; the setup subscription rearms its existing keyboard guard.

Run `smoke.cjs` with the workspace Electron binary for an isolated profile / desktop stub UI check. It checks the home copy, all sources, 12 music presets, five settings categories, retained Mac controls, and opening full setup from Settings. No hardware connection or capture permissions are requested.

`install.cjs` refuses to overwrite a concurrently changed installed archive, backs up the plist, installs the checked archive, updates its integrity hash and verifies signing. It preserves /Applications/grey.wire.app and its identity.
