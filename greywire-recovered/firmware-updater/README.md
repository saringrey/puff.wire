# Official firmware access

The header's Firmware button opens a focused dialog with the connected Peak's reported
firmware revision. Launching disconnects greyWIRE, reserves its Bluetooth connection,
and opens Puffco Connect at https://www.puffco.app/ in an isolated sandboxed Electron
window. That window has no Node integration or greyWIRE preload bridge.

Puffco Connect handles firmware availability and installation. This integration does
not include firmware binaries, a USB flasher, or a chamber-protection bypass.

The native Bluetooth picker requires explicit selection, including when a device
appears under a bootloader name. Closing Puffco Connect releases the connection
reservation; greyWIRE does not automatically reconnect during an update.

Build: `node firmware-updater/build.cjs`, then `node main-menu/package.cjs`.
Tests: `node --test firmware-updater/main.test.cjs`.
The isolated Electron test `smoke.cjs` checks the dialog, loads the actual official
page, and verifies that opening/closing releases its connection reservation. It
does not request a Bluetooth device or send heat commands.

The prior installed archive is saved as `before-app.asar`.
