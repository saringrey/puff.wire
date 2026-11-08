# App-wide UI and typography polish — 2026-11-07

Installed candidate SHA-256: `2deaff0441ce1deb0836dfff5e9a2a544c0125b7f46f9b1c71d786b876727ed2`.

The installed app captured at the start of this task was older than the approved recovery layers. The user explicitly chose **Restore approved layers and polish them**. This layer extracts that fresh archive, restores only the newer `ui-clean` renderer (which includes minimal restoration, motion-audit, Clarity, and profile lighting), and applies the new polish. All 6,304 captured non-renderer files remain byte-identical. Relative to ui-clean, 751 functions/classes are unchanged; only setup CSS injection and the reduced-motion guard in MonoPermission change.

`before-app.asar` and `before-Info.plist` are the actual pre-task installed rollback files. Baseline SHA-256: `369e5433c5aac80006811ab9ad3f38c13a662a58c71b69c1e12ae98b21ca5d9d`.

## Implementation

- `polish.css`: shared type roles, selectable body text, wrapping, tabular numerals, overlay containment, retargetable hover feedback, exact press scale, motion guards, and readable narrow/magnified layouts.
- `build.cjs`: PostCSS transformations applied to both the main and complete shadow-root setup stylesheet; 187 font-size substitutions, 44 hover-rule guards, 14 press-rule guards. `build-report.json` lists selectors, original declaration line numbers, and exact before/after values.
- `verify.cjs`: approved renderer declaration checks, captured non-renderer byte checks, and feature/instrumentation checks.
- `install.cjs`: verifies baseline hash before overwrite, updates ASAR integrity, signs ad hoc, verifies signing, and restores archive/plist on failure.
- `inspect.cjs`: fixture-driven inventory across Device, four Session tool views, eight Lighting chapters, and nine Settings chapters, plus entry states. Run with `stage 1280 1`, `stage 1280 2`, or `stage 320 1`; append `stress` for long profile names.

The current desktop density, existing fonts, ASCII plasma, pixel title, lightning, chapter navigation, launch edge, 38px telemetry strip, idle wake, detailed telemetry preference, and profile-lighting links are retained. At narrow widths the strip becomes two columns to keep its labels readable. The native app's normal window minimum is unchanged. The fixed 8px leading utility belongs to decorative ASCII artwork and is intentionally retained.

## Audit

### Typography — wrapping and readability

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| HIGH — fixed | polish.css:34–64; original selectors listed in build-report.json and approved-inventory.json | Header, music labels, sound labels, and status strip overflow/truncate at 320px | Flow layout, wrapping labels, compact header grid, two-column telemetry | Prevents clipping at narrow widths and magnification |
| HIGH — fixed | polish.css:11; `.session-profile-name` | Long names clipped with ellipsis | Full, breakable names with unitless 1.4 leading | Full profile identity remains available |
| MEDIUM — fixed | build.cjs:4; all selector locations in build-report.json | 9–11.5px interface labels across shell, Session, Lighting, Settings and setup; pixel font sizes | 12px minimum expressed in rem; 14px form text; existing families retained | Consistent readable scale in this dense desktop tool |
| MEDIUM — fixed | polish.css:6–10,65 | Tight wrapping descriptions, headings, preset labels; 10.5/11px SVG curve labels | Role-based unitless leading, balanced headings, pretty paragraphs, 12px SVG labels | Multiline text remains readable without compressed lines |
| LOW — fixed | polish.css:3–5,13–16,59; build.cjs:5–10 | Body-wide selection suppression, scattered smoothing, synthesis suppression, inconsistent numeric declarations | Selectable text, root smoothing, default synthesis, tabular changing values | Text can be copied and changing readings stay aligned |

### UI — interaction and motion

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| HIGH — fixed | build.cjs:26; MonoPermission | Setup nudge uses WAAPI translation regardless of motion preference | Translation only without reduced motion; existing static error/status remains | Reduced motion no longer receives the shake |
| HIGH — fixed | build.cjs:12; all 44 hover rules in main/setup styles | Hover styles also applied to non-hover pointers | Hover rules gated by `(hover: hover)` | Avoids latched hover feedback on touch |
| HIGH — fixed | polish.css:20–22; `.gw-cta.electric-launch`, `.gw-row`, `.gw-chrome` | Hover sheen runs a fixed keyframe timeline | Retargetable background-position/opacity transition | Feedback reverses when the pointer leaves |
| MEDIUM — fixed | build.cjs:13; polish.css:23–31 | Press scales vary between .96, .97, .98; motion guards vary | Enabled press uses exactly .96 / 150ms / ease-out; disabled stays still; movement gated | Consistent feedback without disabled/reduced-motion movement |
| MEDIUM — fixed | polish.css:17–18 | Tab/segment indicators move over 240ms | 120ms retargetable feedback | Frequent navigation responds promptly |
| LOW — fixed | polish.css:19 | Scroll containment differs among panels and overlays | Containment on dialogs, listboxes and panels | Scrolling stays with the active surface |

## Verification

- 24 screen/state inventories at 1280px, 1280px with 200% browser zoom, and 320px: no inspected text under 12px, no text clipping, no text extending beyond the viewport. Intentionally hidden screen-reader labels are excluded. Separate 320px long-profile-name inventory also passes.
- Screenshots inspected for desktop Settings and narrow Lighting/Settings; setup captures retained. This is fixture coverage, not every possible user string or hardware state.
- `quality.cjs candidate`: 18/18 interaction/motion checks pass, including rapid chapters, focus handling, palette scrolling, session details, reduced motion, hidden loops, and trusted slider input.
- `smoke.cjs`: complete setup, required-device failure gating, reveal, 38px desktop strip, telemetry preference persistence pass.
- `setup-narrow.cjs`: complete setup passes from a 320px window; permission panel is 288px wide and fully inside the viewport. Returns to desktop for strip checks.
- `smoke-lighting.cjs`: Session shortcut, custom/preset assignment, persistence, fixture heat activation, unlink and restoration pass; all Lighting/Settings chapter controls remain present.
- `polish-test.cjs`: idle wake, launch handler, pixel title, offline state, exact .96 active transform and disabled identity transform pass.
- `setup-motion.cjs`: all five reduced-motion/cancellation/resize checks pass. Completion uses a bounded three-second phase poll instead of the old brittle 1.8-second sleep; the authored 1.6-second hold is unchanged.
- Installed archive matches candidate hash. `codesign --verify --deep --strict` passes after signing. App relaunched.
- **Not verified:** physical Bluetooth/heating/audio/screen-capture permissions; a manual Animations-panel replay at 10% speed; every hardware/error/loading permutation. Native device code was not changed. No physical heat action was performed.

**Approve — inspected coverage only.** No HIGH findings remain in the inspected surfaces/states.

## Rebuild / rollback

From the repository root: `node greywire-recovered/ui-typography/build.cjs`, then `node greywire-recovered/ui-typography/verify.cjs`. The `approved/` capture is extracted from `../ui-clean/app.asar`; keep it with this layer or re-extract that archive first. Harnesses use the repository Electron executable with `ELECTRON_RUN_AS_NODE=` as documented in motion-audit.

The installer is intentionally one-time against the pre-task baseline. For future changes, capture the now-installed app first and make a new layer. Do not rerun an older installer. Rollback uses this layer's before archive/plist followed by ad-hoc signing and signature verification.
