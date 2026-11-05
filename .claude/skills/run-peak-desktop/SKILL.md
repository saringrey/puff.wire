---
name: run-peak-desktop
description: Build, run, drive, test and screenshot the greyWIRE (formerly Peak Desktop) Electron app (Puffco Peak Pro companion for macOS) headlessly on Linux, and orient an agent continuing work on it. Use when asked to run, start, launch, build, test, screenshot or keep developing peak-desktop.
---

# Run greyWIRE

greyWIRE is an Electron + Vite + React app that controls a Puffco Peak Pro over Web Bluetooth.
The app ships **no simulator** (the owner had it removed). There is no Bluetooth in a container, so the
driver's `fake` command injects a stand-in Peak (`fake-peak.js`) and connects to it, through
`.claude/skills/run-peak-desktop/driver.cjs`, a stdin REPL over Playwright's `_electron`,
run under `xvfb-run` (and tmux when you want to keep it open). All paths below are relative to
the project root (the folder with `package.json`).

## Prerequisites

The container already had Node 22, `xvfb-run`, `tmux` and a global Playwright with Chromium
(`require('playwright')` works from any directory). Nothing else was installed.

```bash
npm install
```

## Build

`npm run build` typechecks the renderer, bundles it into `dist/`, and compiles `electron/` into
`dist-electron/`. The driver launches the **built** app, so rebuild after every change.

```bash
npm run build
npx vitest run
```

## Run (agent path): the driver

One-shot, piping commands (best for scripted checks):

```bash
printf 'launch\nfake\nfit\nkey Space\nwait 5000\naccent\nss heating-device\ntab Session\nfit\ntab Lighting Studio\nhover Ember breath\nss hover-ember\nkey Control+k\ntype clouds\nss palette\nkey Escape\ntab Settings\nfit\nss settings\nerrors\nquit\n' | timeout 120 xvfb-run -a -s "-screen 0 1440x900x24" node .claude/skills/run-peak-desktop/driver.cjs
```

Kept open in tmux (best for exploring):

```bash
tmux new-session -d -s peak -x 200 -y 50 'xvfb-run -a -s "-screen 0 1440x900x24" node .claude/skills/run-peak-desktop/driver.cjs' && sleep 1 && tmux send-keys -t peak 'launch' Enter && sleep 6 && tmux send-keys -t peak 'fake' Enter && sleep 4 && tmux send-keys -t peak 'tab Settings' Enter && tmux send-keys -t peak 'ss settings' Enter && sleep 2 && tmux capture-pane -p -t peak | grep '>' ; tmux send-keys -t peak 'quit' Enter
```

Commands (full list at the top of `driver.cjs`): `launch [web]`, `enter` (clicks "Skip for now" on the setup screen), `fake`, `tab <name>`,
`click <name>`, `hover <name>`, `key <combo>`, `type <text>`, `ss <name>`, `fit`, `accent`,
`eval <js>`, `wait <ms>`, `errors`, `quit`. Screenshots go to `/tmp/peak-shots/` (override
with `SHOTS=`). **Open the PNG and look at it**; `fit` and `accent` are the quick numeric checks:

- `fit` prints `fits` or `OVERFLOW`. It flags anything that ends below `<main>` (the tabs are
  docked in a bar at the bottom of the window, so content must stop above it) and any column that
  needs its own scrollbar. The product rule is that no tab scrolls at the default window size.
- `accent` prints `--color-accent`. While a profile heats it must equal that profile's colour
  (defaults `#7c8cff #5fd3a0 #f59e0b #ff4d6d` for slots 0–3).

`launch web` drives the same UI in plain Chromium at 1360×860 against `vite preview`, which is
faster and has no window chrome. Start the server first:

```bash
nohup npx vite preview --port 4173 --strictPort --host 127.0.0.1 &
printf 'launch web\nfake\nfit\nss web-device\nquit\n' | timeout 60 node .claude/skills/run-peak-desktop/driver.cjs
```

## Run (human path)

`npm run dev` opens the Electron window with Vite hot reload; it is useless headless. To ship
unsigned macOS zips (built fine on Linux):

```bash
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac zip --arm64 --x64 --publish never
```

Output lands in `release/`. Users must run `xattr -cr "greyWIRE.app"` and
`codesign --force --deep --sign - "greyWIRE.app"` once, because the app is unsigned.

## Gotchas

- **Launch Electron by binary path.** The driver passes `executablePath:
  node_modules/electron/dist/electron`, `args: ['.', '--no-sandbox']` (no setuid sandbox in a
  container as root) and a blank `ELECTRON_RUN_AS_NODE`.
- **No simulator in the app.** `createDriver()` uses `window.__GREYWIRE_TEST_DRIVER__` when set;
  `fake` evaluates `fake-peak.js` to set it, then clicks "Connect your Peak Pro" on the setup screen.
  Keep that file in step with `PuffcoDriver` in `src/services/types.ts`.
- **A splash opens every launch** (`src/components/shell/Splash.tsx`, sound `src/assets/ui-reveal.mp3`).
  Phases: intro (2.6s, reveal sound) → setup screen (Bluetooth, notifications, music sync, album
  colours, "Connect your Peak Pro") → on first telemetry: `src/assets/connected.mp3`, the device lights
  up for 1.5s, then the splash dissolves while `App.tsx` scales/blurs the main UI in (1.1s).
  It swallows every key (Space would heat the Peak behind it); Escape skips, Enter connects.
  `enter` clicks "Skip for now"; `fake` connects through the setup screen, or via the header's Connect after `enter`. Bluetooth shows as
  unavailable under xvfb, which is expected. While disconnected, the splash and `RigPreview` show only
  a silhouette (never the last device); connecting reveals the real photo. The splash key handler
  must stand down once the phase is leaving/gone, or it swallows the Live pad and every shortcut.
- To test held keys (Live pad is hold-to-light), `key` presses and releases; instead use
  `eval document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"s",bubbles:true}))`, `wait 200`,
  then read the pad's `aria-pressed`.
- **WebGL under xvfb needs SwiftShader**: the driver passes `--use-angle=swiftshader
  --enable-unsafe-swiftshader`, otherwise the liquid-metal buttons log "WebGL is not supported".
- **Persisted state**: Electron keeps using the old `Peak Desktop` userData folder when it exists
  (`electron/main.ts`), so the rename did not wipe settings.
- **The Electron page is 833px tall in xvfb**; web mode is 860. Check `fit` in both.
- **Headless WebGL is SwiftShader**, which is slow on the CPU. Don't benchmark the background
  there. Use `?render=2d` to force the Canvas2D path when comparing, and measure main-thread
  work with CDP `Performance.getMetrics` (TaskDuration), not FPS.
- **Space is a global shortcut** (heat favourite / stop). The handler skips focused buttons,
  switches and sliders so Space still presses those, but it fires on a focused tab.
- **Type right after `key Control+k` is fine now** because the palette input uses `autoFocus`.
  An earlier rAF focus dropped the first characters.
- **electron-builder needs `--publish never`**, or it fails with
  `Cannot read properties of null (reading 'provider')`.
- **Persisted state lives in localStorage** (zustand `persist`, settings version 3 with a
  migration). `lastColorway` remembers the user's Peak so the device photo is right while offline.

## Troubleshooting

- `page.goto: net::ERR_CONNECTION_REFUSED` in `launch web`: `vite preview` isn't running;
  start it as above after `npm run build`.
- Blank GL-versus-2D comparison shots: hide `#root > *:not(canvas)`, not `#root`; the canvas
  lives inside `#root`.
- `run launch first`: every command except `launch`/`quit` needs a window.

## Continuing work: where things are

| Area | Files |
| --- | --- |
| Shell, theme, ⌘K palette, shortcuts, bottom tab bar (`TabBar` in `Header.tsx`) | `src/App.tsx`, `src/components/shell/` |
| Tabs (three-column, no-scroll layouts) | `src/components/tabs/*Tab.tsx`; shared `Group`, `Column`, `Row` in `src/components/ui/controls.tsx` |
| Animated background | `src/engine/ditherGL.ts` (WebGL2 shader), `ditherEngine.ts` (2D fallback, FPS caps), `src/components/background/DitherCanvas.tsx` |
| Frame budget | `src/lib/ticker.ts` (one shared 30fps rAF; 8fps unfocused; off when hidden). Use `onTick` for any new animation, never your own rAF |
| Device protocol | `src/services/puffcoService.ts` (BLE, Lorax paths in `src/lib/lorax.ts`, auto-reconnect), `fake-peak.js` in this skill (headless stand-in only) |
| State | `src/store/` (`usePuffcoStore` live device + `useHeatTheme`, `useSessionPlan` profiles/colours/curves/log, `useLighting`, `useSettings`) |
| Lights | `src/lighting/lightEngine.ts` (zone compute per source, music styles, drop detector, Live pad, Autopilot, crossfade, sleep timer; 80 ms device frames), `presets.ts`, `palette.ts` (album/photo colours), `nowPlaying.ts` (Spotify/Apple Music via `now-playing` IPC + osascript), `livePad.ts` (A–K keys, Q strobe, T tap tempo). `RigPreview.tsx` draws the product photo (`src/assets/devices/peak-pearl.png` / `peak-onyx.png` / `peak-plasma.png`, picked by `photoFor(colorway)`) with the light zones composited on it. The photos are sarin's product shots with the glass made see-through (it carried the white studio backdrop), so the under-glass light is drawn as a fill clipped to the glass (`glassPath`, following each photo's `rim`); `peak-silhouette.png` is the solid Onyx outline for the disconnected state |
| Motion and surfaces | One vocabulary for splash and app, in `src/index.css` under "greyWIRE motion": `gw-rise` (blur-up entrance, `--d` delay), `gw-stage` on each tab (blocks rise column by column; `Column` adds `gw-col`), `gw-line`/`gw-rule` (hairlines draw open), `gw-row` (hover sheen), `gw-chrome` (liquid-metal rim on hover/selected, `gw-hover-only` keeps an existing selected style), `gw-pill` (the sliding tab indicator in `TabBar`), `gw-shine` (light band through the temperature, needs `data-shine`), click ripples via `useRipples` in `App.tsx`. `gw-hold` pauses the tab entrance until the splash leaves. Tokens: `--gw-ease`, `--gw-glow` (cool steel, the dark-mode glow), `--gw-chrome` |
| Buttons | `Button variant="primary"` renders `src/components/ui/liquid-metal-button.tsx` (WebGL, `@paper-design/shaders` 0.0.82); every other variant uses the `.btn-metal` CSS rim in `src/index.css`. Keep WebGL buttons to a handful per screen |
| Mac extras | `src/services/extras.ts` (power saver, notifications, profile light scenes, clean reminder, CSV), `desktopSync.ts` (Dock icon), `electron/main.ts` (tray, global shortcuts, powerMonitor IPC) |

Lighting on the real Peak (tests in `src/services/puffcoLights.test.ts`, checked live on a Peak Pro
with firmware API 39, `/p/sys/fw/api`): every light is a **CBOR lamp**, not raw bytes. A steady
colour is `{"lamp":{"name":"solid","param":{"color":h'RRGGBB'}}}` (35 bytes, `lampSolid` in
`src/lib/lorax.ts`), written with WRITE_SHORT flags `0x04` (truncate). Without truncation, or with
the old 8-byte `[r,g,b,0,anim,0,0,0]`, the write returns status 0 but corrupts the file and the Peak
ignores it; that was the "lights do nothing" bug. Sequence: `/u/app/ui/stlm`=0, `/p/app/ltrn/cmd`=1,
`/p/app/ltrn/time` float32 7200, then lamps to `/p/app/ltrn/colr` (live, 80 ms writes are fine).
The lantern stops when Bluetooth drops, so the driver re-arms it after every reconnect; setting the
Studio to Off sends cmd=0 and restores the user's `/u/app/ui/lbrt` (zones base, mid, glass, logo;
persisted, so never stream it). Profile lights live in `/u/app/hc/N/colr` (same CBOR; Puffco-app
moods are `pikaled2`/`migrtn1` with a `meta` key, up to ~800 bytes), written only by the explicit
"Set on Peak" button. Reads over ~128 bytes fail (status 122): read files in 100-byte chunks by
offset (`readFile`). Avoid opcode 0x20; it dropped the link. Old firmware falls back to the 8-byte
colour (`lightFormat` 'raw'). Electron sets `backgroundThrottling: false` so music sync keeps
streaming while Spotify covers the window.

Hardware facts that constrain features: the serial comes from Lorax `/p/sys/hw/ser` (GATT 0x2A25
is blocklisted in Chromium); the model string gives the colourway. The Peak Pro shows one colour
at a time plus per-zone brightness, doesn't report button presses, and has a profile-colour field
(`/u/app/hc/N/colr`) that the app writes only on request. Before claiming a change works: `npm run build`,
`npx vitest run`, then the driver run above with `fit` on every tab and a look at the screenshots.
