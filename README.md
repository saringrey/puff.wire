# greyWIRE

A macOS desktop controller for the Puffco Peak Pro (including the 3DXL chamber), built with
Electron, Vite, React, TypeScript and Tailwind CSS. It talks to the device over Bluetooth LE
using the Lorax protocol.

## Run it

```bash
npm install
npm run dev        # Vite + Electron with hot reload
npm run dev:web    # browser only, at http://127.0.0.1:5173 (Web Bluetooth in Chrome)
npm test           # protocol, colour pipeline and thermal-model tests
npm run dist:mac   # unsigned .dmg in release/ (arm64 + x64)
```

On first connect macOS asks for Bluetooth permission. The packaged app declares
`NSBluetoothAlwaysUsageDescription` in its Info.plist; when running `npm run dev`, macOS
attributes the request to the Electron binary instead.

## Performance and polish (round 3)

- The dithered background renders in a WebGL2 shader (Canvas2D fallback with `?render=2d`), capped at
  60fps, 8fps when the window is behind, and paused when hidden. All small animations share one
  30fps ticker. Glass panels no longer blur the moving background.
- Every tab fits the window in columns with no scrolling.
- The header shows the real serial (Lorax `/p/sys/hw/ser`) and model, and the rig preview draws a
  Peak Pro in the detected colourway (or the one picked in Settings).
- Hovering or clicking a light preset previews it on the rig.
- While a profile heats, the whole UI takes that profile's colour (set per profile in Session).

Ten upgrades: ⌘K command palette; keyboard shortcuts (1–4 tabs, Space heat/stop, B boost, W swab);
Bluetooth auto-reconnect; background notifications; per-profile lighting scenes; a sessions-left
estimate; a 14-day usage sparkline; CSV export of the session log; a power saver that kicks in on
battery; and a chamber clean reminder.

Agents: `.claude/skills/run-peak-desktop/SKILL.md` explains how to build, drive and screenshot the
app headlessly, and maps the code.

## Why Electron, not Tauri

Tauri on macOS renders with WKWebView, which has no Web Bluetooth. Electron ships Chromium,
whose Web Bluetooth is backed by CoreBluetooth, so the renderer can talk to the Peak Pro
directly with no native bridge. Electron has no device-picker UI, so `electron/main.ts`
answers `select-bluetooth-device` by choosing the first device named like a Puffco
(`Peak…`, `Puff…`) and gives up after 15 seconds.

## The four tabs

- **Device**: big live temperature, one-tap Heat (your starred profile), Warm swab, Stop and Boost,
  a lit preview of the rig, battery with charge ETA and 80% dock mode, chamber health, usage.
- **Session**: five visualisers (dial, ASCII hourglass, thermal column, spectrum, monospace clock),
  profile editor with vapor levels, multi-stage heat curves with a drag-to-edit designer, live
  draw meter and heat chart, auto-boost, and a session log with average draw and stability.
- **Lighting Studio**: built-in dynamic presets, your own presets (pattern, colours, speed, spread),
  a four-track keyframe timeline (up to 120 s), music sync from system audio or an input device,
  screen ambilight, the device's own modes, brightness, and idle desk-art mode.
- **Settings**: units, nameplate, look (accent, tint, background photo, `.pufftheme`
  import/export, profile morphing), sound packs and custom sounds, menu bar, global hotkeys,
  live Dock icon, dock-mode webhook, and the Apple Watch LAN bridge.

## Layout

| Path | What it is |
| --- | --- |
| `electron/main.ts` | Window, Bluetooth chooser, screen/system-audio capture, tray, hotkeys, Dock icon, Watch WebSocket bridge, webhook |
| `src/lib/lorax.ts` | Lorax framing, SHA-256 access handshake, VFS paths, byte decoders |
| `src/lib/curves.ts`, `src/lib/draw.ts` | Heat-curve setpoints and draw inference |
| `src/services/puffcoService.ts` | Web Bluetooth driver: connect, auth, polling, commands, live setpoint, light streaming |
| `src/services/{soundManager,themeEngine,desktopSync}.ts` | Sounds, `.pufftheme` and palette morphing, macOS surfaces |
| `src/lighting/*` | Presets, timeline shows, audio analysis, ambilight, and the 30 fps light engine |
| `src/store/*` | Zustand stores: device, session plan and log, lighting, settings |
| `src/engine/ditherEngine.ts` | Canvas2D dither of the background photo (Bayer 4×4, ripple/wave/pulse, tint, bloom, vignette) |
| `src/components/tabs/*` | The four tabs; supporting components sit beside them by area |

## Music sync

"This Mac" captures system audio through Electron's loopback audio on screen capture, so it follows
Spotify, Apple Music or a browser tab without any account linking. It needs macOS 13 or later and
the Screen & System Audio Recording permission. "Input device" uses a microphone or a virtual
device such as BlackHole. Audio is analysed locally and never recorded.

## Hardware limits

The Peak Pro takes one lantern colour plus a brightness per LED zone, so four-colour designs are
blended to one hue on the device. Button presses, custom haptics, heater power, duty, coil
resistance and RSSI are not exposed over BLE; Curve streaming
and warm swab write the live setpoint (`/p/app/thc/temp`) and have not yet been tested on hardware.

## Protocol notes

Ported from [puffco-py](https://github.com/SoyMilkIsOk/puffco-py) and
[puff-studio](https://github.com/SoyMilkIsOk/puff-studio). Commands are
`[seq u16 LE][opcode][payload]` written to the Lorax command characteristic; replies arrive as
notifications `[seq u16 LE][status][payload]`. Access is unlocked with
`SHA256(masterKey ‖ seed[0:16])[0:16]`. Temperatures are float32 °C; durations are written back in
whichever format (float32 or uint32 seconds) the device used when it was read.

On current firmware (API 39) every light is a CBOR lamp, e.g.
`{"lamp":{"name":"solid","param":{"color":h'RRGGBB'}}}`, written with WRITE_SHORT flag `0x04` so the
old file is truncated. The app arms the lantern (`/u/app/ui/stlm` 0, `/p/app/ltrn/cmd` 1,
`/p/app/ltrn/time` 7200 s) and streams lamps to `/p/app/ltrn/colr`; "Set on Peak" in Session writes a
lamp into the profile (`/u/app/hc/N/colr`). The old 8-byte colour other tools use is accepted but
ignored by this firmware. Lighting Studio shows whether the Peak accepted the last light write.

What the firmware does **not** expose over BLE, as far as either reference knows: heater power,
duty cycle, chamber resistance and RSSI. On real hardware the app shows these as "—" with an
explanation, and shows cell voltage as an estimate derived from battery %.

## Behaviour worth knowing

- **Vapor level** (Standard / Max / 3DXL Cloud) is an app-side setting per profile. When you heat
  a profile it is written to the device with +0°F, +10°F, or +20°F and +15 s respectively. The card
  shows the exact values that will be sent. 3DXL Cloud unlocks only when a 3DXL chamber is detected.
- **Boost** writes the device's boost settings to +10°F / +15 s (once per connection) and then
  sends the boost command, so it works the same as pressing boost on the device.
- **Lighting** streams to the device about 12 times a second (80 ms frames). The Peak lets go of
  app-driven lights when Bluetooth drops; Set on Peak (Session) stores a colour in a profile.
- **Lighting Studio** sources: presets, my presets (or one made from a photo), timeline, music sync
  (five styles, album colours from Spotify / Apple Music, drop detector), Autopilot (a scene
  playlist that changes on the beat), Live pad (A–K pads, Q strobe, T tap tempo), screen sync and
  device modes; plus crossfades between scenes and a sleep timer.

## Background engine

`DitherEngine` follows the recipe's pipeline order. Work that depends only on the source image
(the background photo, its blurred backdrop, per-cell average colour, brightness /
contrast / saturation / grayscale) is done once per resize. Each frame then only does per-cell
ripple, the Bayer threshold `lum × 1.25 − bayer`, batched dot fills by quantised colour, a
soft-light tint rectangle, a quarter-resolution bloom, and a vignette. The ripple centre eases
toward the cursor and drifts back to centre after 2.5 s idle. While heating, ripple amplitude and
speed rise and the tint moves toward `#f59e0b`. With reduced motion enabled the background renders
a single still frame.

Only the effects the recipe enables are implemented: `renderMode: "dither"`, bloom and vignette.
The disabled effects (glitch, scan lines, grain and so on), lights and mask are typed in the
config but not rendered.
