---
name: run-peak-desktop
description: Build, run, drive, test and screenshot the grey.wire (formerly Peak Desktop) Electron app (Puffco Peak Pro companion for macOS) headlessly on Linux, and orient an agent continuing work on it. Use when asked to run, start, launch, build, test, screenshot or keep developing peak-desktop.
---

# Run grey.wire

grey.wire is an Electron + Vite + React app that controls a Puffco Peak Pro over Web Bluetooth.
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

Output lands in `release/`. Users must run `xattr -cr "grey.wire.app"` and
`codesign --force --deep --sign - "grey.wire.app"` once, because the app is unsigned.

## Gotchas

- **Launch Electron by binary path.** The driver passes `executablePath:
  node_modules/electron/dist/electron`, `args: ['.', '--no-sandbox']` (no setuid sandbox in a
  container as root) and a blank `ELECTRON_RUN_AS_NODE`.
- **No simulator in the app.** `createDriver()` uses `window.__GREYWIRE_TEST_DRIVER__` when set;
  `fake` evaluates `fake-peak.js` to set it, then clicks "Connect your Peak Pro" on the setup screen.
  Keep that file in step with `PuffcoDriver` in `src/services/types.ts`.
- **The startup intro opens every launch** (`src/intro/`, mounted by `<Intro>` in `App.tsx` into an
  open shadow root `#greywire-intro` with its own Tailwind build, `intro.css?inline`). First run
  (`localStorage['greywire.intro']` has no `done`): loading counter → "IGNITE [START] THE PEAK" →
  click and hold (1.6 s) → the chrome-tile shell around the 3D stage shatters (a violet bloom, never a
  white flash) → setup steps Bluetooth, Alerts, Music, Covers (each needs Allow or Not now before you
  can scroll on; ArrowDown/wheel advance) → Ready → Enter. Later launches play the short splash
  into the **welcome** (`WelcomeBack.tsx`, copy built by the pure `welcome.ts` from what `host.ts`
  gathers: time-of-day greeting with the Peak's name, battery / last session / sessions this week /
  dabs since clean from `settings.lastSeen` and the session log) and enter on their own after ~5 s,
  or on any click or key; "[Run setup again]" reruns setup. Settings → Startup ("Replay setup",
  "Welcome") and the ⌘K palette replay either one over the running app (`useIntro.replay`). The stage
  (`PeakStage.ts`, three.js) shows the real product photo of your colourway, lit through
  `paintDevice()` from `RigPreview.tsx`. A key guard (`keys.ts`) swallows every key until the intro
  has gone so Space can't heat the Peak behind it. `enter` in the driver skips setup or waits out the
  splash. Bluetooth shows as off under xvfb, which is expected.
- **Pointer**: the system cursor is hidden everywhere (`html.gw-own-cursor`, and `*` in intro.css inside the
  shadow root). `CursorDot` (a manual popover, so it stays above `<dialog>`s) and the intro's `.intro-cursor`
  draw a white dot under `mix-blend-mode: difference` that opens into a 48px disc over pressable things, so
  it shows the negative of what is under it; over text fields it is a caret bar. The intro's hold orb keeps
  its ink fill. On macOS the window's drag strip still shows the system arrow (drag regions are native).
- **Offline, `RigPreview` shows your real Peak with its lights off** (the colourway from Settings or
  the last device); connecting lights it up.
- To test held keys (Live pad is hold-to-light), `key` presses and releases; instead use
  `eval document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"s",bubbles:true}))`, `wait 200`,
  then read the pad's `aria-pressed`.
- **WebGL under xvfb needs SwiftShader**: the driver passes `--use-angle=swiftshader
  --enable-unsafe-swiftshader`, otherwise the liquid-metal buttons log "WebGL is not supported".
- **Name**: the app is **grey.wire**, lowercase with the dot, everywhere a person sees it (title bar,
  intro hero word, Device tab word, window title, tray, macOS bundle `grey.wire.app`). `BRAND` in
  `src/lib/brand.ts`. It was "Peak Desktop", then "greyWIRE". The bundle id stays `dev.greywire.app`
  and internal keys (`greywire.intro`, `#greywire-intro`, the npm name) stay as they are.
- **Display face**: headings, titles, giant words and big numbers use the pixel-grid **Code** font
  (`--font-mega`, `@font-face 'GW Code'` in `src/index.css`, file in `src/assets/fonts/`, CC BY-ND 3.0:
  never edit the TTF, keep the credit in README and Settings). It is ASCII only and very wide, so every
  `font-mega` rule carries `--mega-track` (-0.25em) and `°`/`—`/`→` go through `megaText()` in
  `src/components/ui/ascii.tsx`. `Scramble` there decodes headings through ASCII noise; `gw-caret`
  adds the blinking `_`. Anton is gone.
- **Persisted state**: Electron keeps using the old `Peak Desktop` (or `greyWIRE`) userData folder when
  it exists (`electron/main.ts`), so the renames did not wipe settings.
- **Hold to shatter under xvfb**: the hold adds at most 0.05 s per frame and SwiftShader runs a few fps,
  so hold the mouse for ~10 s, not 1.6 s.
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
| Shell, theme, ⌘K palette, shortcuts, bottom tab bar (`TabBar` in `Header.tsx`), Firmware (`FirmwareEntry.tsx`: opens Puffco's own puffco.app updater in a sandboxed window from `electron/firmwareUpdater.ts`, and holds grey.wire's connection while it's open) | `src/App.tsx`, `src/components/shell/`, `electron/firmwareUpdater.ts` |
| Tabs (three-column, no-scroll layouts) | `src/components/tabs/*Tab.tsx`; shared `Group`, `Column`, `Row` in `src/components/ui/controls.tsx` |
| Animated background | `src/engine/ditherGL.ts` (WebGL2 shader), `ditherEngine.ts` (2D fallback, FPS caps), `src/components/background/DitherCanvas.tsx` |
| Frame budget | `src/lib/ticker.ts` (one shared 30fps rAF; 8fps unfocused; off when hidden). Use `onTick` for any new animation, never your own rAF |
| Device protocol | `src/services/puffcoService.ts` (BLE, Lorax paths in `src/lib/lorax.ts`, auto-reconnect), `fake-peak.js` in this skill (headless stand-in only) |
| State | `src/store/` (`usePuffcoStore` live device + `useHeatTheme`, `useSessionPlan` profiles/colours/curves/log, `useLighting`, `useSettings`) |
| Lights | `src/lighting/lightEngine.ts` (zone compute per source, music styles, drop detector, Live pad, Autopilot, crossfade, sleep timer; 80 ms device frames), `presets.ts`, `palette.ts` (album/photo colours), `nowPlaying.ts` (Spotify/Apple Music via `now-playing` IPC + osascript), `livePad.ts` (A–K keys, Q strobe, T tap tempo). `RigPreview.tsx` draws the product photo (`src/assets/devices/peak-pearl.png` / `peak-onyx.png` / `peak-plasma.png`, picked by `photoFor(colorway)`) with the light zones composited on it. The photos are sarin's product shots with the glass made see-through (it carried the white studio backdrop), so the under-glass light is drawn as a fill clipped to the glass (`glassPath`, following each photo's `rim`); before a device connects the photo is drawn with every zone off |
| Motion and surfaces | The intro's language carries into the app (`src/index.css`, "The intro's language in the main UI"; components in `src/components/ui/motion.tsx`): the Code pixel face (`font-mega`) for headlines, big numbers and each tab's giant outlined word (`TabWords` in `App.tsx`, slides like the setup steps), mono caps labels (`gw-label`), `CtaButton` (the ink pill with a coloured well, one per screen) and `BracketButton` ("[ Warm swab ]"), `RevealLines` (lines rise out of a mask), `GwSegmented` and the tab bar's sliding ink chip (`useGwIndicator`), `GwNumber` (eased telemetry), the trailing cursor dot that rings over controls (`CursorDot`), and hover ticks (`sfx.uiTick`, silent when grey.wire's sounds are off). Utilities shared with the intro: `text-chrome`, `text-outline(-soft)`, `chrome-rim`, `halftone`. Older pieces: `gw-rise` (blur-up entrance, `--gw-delay` or `--d` delay), `gw-stage` on each tab (blocks rise column by column; `Column` adds `gw-col`), `gw-line`/`gw-rule` (hairlines draw open), `gw-row` (hover sheen), `gw-chrome` (liquid-metal rim on hover/selected, `gw-hover-only` keeps an existing selected style), `gw-pill` (the sliding tab indicator in `TabBar`), `gw-shine` (light band through the temperature, needs `data-shine`), click ripples via `useRipples` in `App.tsx`. `gw-hold` pauses the tab entrance until the intro leaves. Tokens: `--gw-ease`, `--gw-glow` (cool steel, the dark-mode glow), `--gw-chrome` |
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
