# release-grid — chained splash, permission rework, deeper settings, dithered cursor

Installed 2026-11-07 on top of `free-rework`. Captured archive `before-app.asar`
sha256 `4157c3a855aa6f431035e521ee633343e38970444f549f555632de28cd17f48f`;
built `app.asar` sha256 `5f8b99d6a461dbe19aa6c6ffa4bb4f4e4fa0148774a6171757c129ac351a5516`.

Run `build.cjs`, `verify.cjs` and `install.cjs` with plain `node`. Behaviour harnesses run
with the repo Electron and `ELECTRON_RUN_AS_NODE=` (see `../ui-typography/README.md`).

## What changed

### Splash / start screen
- The centre press-hold control is gone. Pressing anywhere on the gate now advances the
  phase **and** starts charging in the same gesture (`gj` pointerdown), so there is no dead click.
- `press&hold` sits centred at the bottom, slowly breathing (`gw-press-breathe`), with a
  hairline charge meter under it driven by the existing `--gw-charge` custom property.
- The chained rig is now visible on the splash. The scene canvas was gated on
  `hold || tiers || exit`, so during the gate you saw type over an empty field; `gate` was
  added to that condition.
- **Cage lines.** `gwDrawCage` derives the latitude/longitude topology from `tileData`
  (it counts the shared `dir.y` run to get `cols`, so it survives a fragment-count change),
  projects each fragment once per frame, and strokes the connecting edges into the existing
  2D fx canvas in four depth lanes. Lines tighten and shudder as the hold charges, then snap
  outward from the centre and fade over 550 ms on release. 3D `LineSegments`/`LineBasicMaterial`
  are tree-shaken out of the shipped bundle, so the fx canvas is the only place lines can be drawn.
- Lightning stays white; the wordmark stays behind the globe.

### Permission steps
- Titles are lowercase: `device access`, `audio reactivity`, `dab ready notification`
  (music/album labels lowercased too for consistency).
- `connect` is a smaller blacked-out pill with a light sweep animating inside it; declines are
  lowercased; `simulator` is plain text on its own line rather than a third button.
- `three clicks / to freedom` moved off the main screen and off the hero scroll cue, and now
  renders only on permission steps, right-aligned under the wordmark in the Code face.

### Settings
- The Sound category is removed and the default pack is forced at both read sites
  (`o2`'s default parameter and `yv`), so a stored `soundPack` can no longer silence or swap cues.
- Panel padding, row padding and label/control flex were fixed — the row text was sitting
  against the panel edge.
- The rail column widened 112px → 176px with larger buttons, and the selected category carries
  a moving light shader (`gw-rail-shader`).
- Nine new settings, each wired to a value that was previously hardcoded:
  - Your Peak: boost push, boost hold, warm swab target, warm swab hold, end warning
  - Lights: brightness ceiling (scales `streamLight` master)
  - Look: field density (`GlyphTide` cellSize), field frame rate (fps cap)
  - Mac: telemetry rate (idle poll interval)
  Defaults live in the settings store; every read uses `??` so profiles written before this
  layer keep working.

### Cursor
The dot keeps `mix-blend-mode: difference` (the negative) but is now a dithered dot matrix that
crawls, and on interactive elements it expands into a dithered ring that rotates.

## Performance

Removed real per-frame waste in the intro scene: three `canvas.clientWidth/Height` layout reads
per arc and per frame (now cached in `_W`/`_H` at resize), two array allocations per frame in
`electrify` (in-place compaction via `gwCompact`), and a second `core()` projection inside the
arc loop.

**Measured, not assumed:** `perf.cjs` samples rAF intervals for 4 s while the scene, cage,
lightning and field all run. Both this layer and `free-rework` come back
`p50=8.3ms p95=9.2ms worst=9.4ms >26ms=0` — the intro was already pinned to the display refresh
rate, so the savings do not show as frame time. The useful result is the other direction: the
new cage adds 60 projections and ~108 stroked segments per frame and costs nothing measurable.
If a slower machine shows headroom, field density and field frame rate are now user-facing.

## Files

| File | Purpose |
|---|---|
| `build.cjs` | Guarded string patches; every anchor asserts its occurrence count |
| `grid.css` | Appended last in both the document stylesheet and the intro shadow stylesheet |
| `Release.jsx` | Appended runtime: cage, compaction, settings rows (mutates `a2` at module scope) |
| `verify.cjs` | Proves only `cj, MonoIntroView, gj, MonoPermission, xj, T3, yv, GlyphTide, o2, Aj` changed |
| `grid-test.cjs` | Behaviour harness for every bullet above |
| `perf.cjs` | Frame-time probe; pass a stage dir and a label |
| `look.cjs` | Timed screenshots of gate / hold / release |

`smoke`, `setup-narrow`, `setup-motion`, `sim-test`, `smoke-lighting`, `polish-test`, `quality`
are inherited and updated for the new gate gesture, the lowercase titles, plain `simulator`
text, and 8 Settings chapters instead of 9.
