# puff.wire

A macOS desktop controller for the Puffco Peak Pro (including the 3DXL chamber), built with
Electron, Vite, React, TypeScript and Tailwind CSS. It talks to the device over Bluetooth LE
using the Lorax protocol and ships with a physics-based simulator for working without hardware.

> **Experimental rewrite — not the release source.** Releases are assembled from the captured
> layers in [`greywire-recovered/`](../greywire-recovered/) (currently `sim-light-status`), using
> `release-grid/package-mac.cjs` and `win-port/package-win.cjs`. This checkout is the in-progress
> rewrite, so its UI and behaviour can lag the shipped app. `npm run dist:mac` builds an unsigned
> `.dmg` from this source only. **Do not use it to overwrite `/Applications/puff.wire.app`** —
> the installed bundle carries the approved layers and is the template both release packagers copy.

## Run it

```bash
npm install
npm run dev        # Vite + Electron with hot reload
npm run dev:web    # browser only, at http://127.0.0.1:5173 (simulator, or Web Bluetooth in Chrome)
npm test           # protocol, colour pipeline and thermal-model tests
npm run dist:mac   # unsigned .dmg in release/ (arm64 + x64)
```

On first connect macOS asks for Bluetooth permission. The packaged app declares
`NSBluetoothAlwaysUsageDescription` in its Info.plist; when running `npm run dev`, macOS
attributes the request to the Electron binary instead.

## Why Electron, not Tauri

Tauri on macOS renders with WKWebView, which has no Web Bluetooth. Electron ships Chromium,
whose Web Bluetooth is backed by CoreBluetooth, so the renderer can talk to the Peak Pro
directly with no native bridge. Electron has no device-picker UI, so `electron/main.ts`
answers `select-bluetooth-device` by choosing the first device named like a Puffco
(`Peak…`, `Puff…`) and gives up after 15 seconds.

## Layout

| Path | What it is |
| --- | --- |
| `electron/main.ts` | Frameless window (`hiddenInset` traffic lights), Bluetooth chooser, production CSP |
| `src/lib/lorax.ts` | Lorax framing, SHA-256 access handshake, VFS paths, byte decoders |
| `src/services/puffcoService.ts` | Web Bluetooth driver: connect, auth, adaptive polling, commands |
| `src/services/mockPuffco.ts` | Simulator: lumped thermal model, heater control, battery, radio |
| `src/store/usePuffcoStore.ts` | Zustand state machine: `DISCONNECTED → SCANNING → CONNECTING → CONNECTED ⇄ HEATING ⇄ READY` |
| `src/engine/ditherEngine.ts` | Canvas2D dither pipeline (Bayer 4×4, ripple, tint, bloom, vignette) |
| `src/engine/ditherConfig.ts` | The 21st.dev recipe parameters, typed |
| `src/components/*` | Dial, heat curve, profiles, telemetry, mood light, title bar, session bar |

## Protocol notes

Ported from [puffco-py](https://github.com/SoyMilkIsOk/puffco-py) and
[puff-studio](https://github.com/SoyMilkIsOk/puff-studio). Commands are
`[seq u16 LE][opcode][payload]` written to the Lorax command characteristic; replies arrive as
notifications `[seq u16 LE][status][payload]`. Access is unlocked with
`SHA256(masterKey ‖ seed[0:16])[0:16]`. Temperatures are float32 °C; durations are written back in
whichever format (float32 or uint32 seconds) the device used when it was read.

What the firmware does **not** expose over BLE, as far as either reference knows: heater power,
duty cycle, chamber resistance and RSSI. On real hardware the app shows these as "—" with an
explanation, and shows cell voltage as an estimate derived from battery %. The simulator fills in
all of them.

## Behaviour worth knowing

- **Vapor level** (Standard / Max / 3DXL Cloud) is an app-side setting per profile. When you heat
  a profile it is written to the device with +0°F, +10°F, or +20°F and +15 s respectively. The card
  shows the exact values that will be sent. 3DXL Cloud unlocks only when a 3DXL chamber is detected.
- **Boost** writes the device's boost settings to +10°F / +15 s (once per connection) and then
  sends the boost command, so it works the same as pressing boost on the device.
- **Mood light** modes are app-level. Lantern writes a static colour; on CBOR firmware (API 39+)
  Pulse and Disco also write a static colour today, because the device's own breathing/disco
  animations are not addressed over BLE yet. Stealth turns the lantern off. Colour changes are
  sent live, debounced to one write every 140 ms.
- **Simulator** turns on automatically when Web Bluetooth is unavailable, and can be toggled from
  the title bar. Its battery recharges itself quickly when it falls below 8%.

## Background engine

`DitherEngine` follows the recipe's pipeline order. Work that depends only on the source image
(the procedural Peak Pro silhouette, its blurred backdrop, per-cell average colour, brightness /
contrast / saturation / grayscale) is done once per resize. Each frame then only does per-cell
ripple, the Bayer threshold `lum × 1.25 − bayer`, batched dot fills by quantised colour, a
soft-light tint rectangle, a quarter-resolution bloom, and a vignette. The ripple centre eases
toward the cursor and drifts back to centre after 2.5 s idle. While heating, ripple amplitude and
speed rise and the tint moves toward `#f59e0b`. With reduced motion enabled the background renders
a single still frame.

Only the effects the recipe enables are implemented: `renderMode: "dither"`, bloom and vignette.
The disabled effects (glitch, scan lines, grain and so on), lights and mask are typed in the
config but not rendered.
