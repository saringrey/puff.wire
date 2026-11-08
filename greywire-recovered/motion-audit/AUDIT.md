# grey.wire animation audit — 2026-11-06

The renderer's shared motion paths were reworked across startup, the main shell, Session, all eight Studio chapters, all nine Settings chapters, command search and the pointer-reactive background. The minimal presentation and existing feature set remain intact.

## Findings and changes

| Area | Finding | Rework |
| --- | --- | --- |
| ASCII background | Thousands of repeated glyph rasterizations at display refresh; two fields running during setup | Build a glyph atlas on resize, paint only changed cells, align to device pixels, cap DPR at 1.5. Cadence adapts to pointer activity: 60 fps active, 30 focused idle, 20 unfocused/power saver. Pause the covered main field during setup. |
| Navigation | Outgoing chapters duplicated full control trees for 460 ms; overlapping blur and stagger effects delayed legibility | Mount one chapter body. Use one directional 220 ms fade/10 px movement. Remove secondary row reveals and blur. Rapid navigation settles on the requested chapter. Preserve native editing keys. |
| Text and values | Scrambled letters caused repeated React updates and obscured labels; numbers lagged by 420 ms | Labels remain fully readable, with a subtle 180 ms word entrance. Numeric values interpolate for 180 ms through a DOM ref, support interruption and retain their type hierarchy. |
| Setup and launch | Repeated flashes, long handoff, frame-rate-dependent movement and unnecessary hidden rendering | Retain the lightning/depth presentation; use one release pulse and a 900 ms launch fade/scale. Make smoothing/particle damping time based, reuse the quaternion, cache setup text nodes, advance granted permissions promptly, stop hidden loops and cancel holds on pointer cancellation/window blur. |
| Reduced motion | Decorative field kept moving after a live preference change; static rig could fail to repaint on resize | Listen to live system preference changes. Freeze decorative fields, snap values/rig smoothing, remove camera flight and use short fades. Invalidate the static rig on resize. Restore the native cursor. |
| Indicators and chrome | Repeated geometry reads/writes; endless decorative shimmer | Batch and cache indicator measurements, cancel scheduled work on disposal, replace perpetual decorative effects with brief hover/press feedback. Retain meaningful heat, connection and music status feedback. |
| Session details | Cleanup depended on arbitrary transition events | Unmount chart content after its grid transition with a cancelable fallback; release immediately with reduced motion. |
| Command palette | Abrupt appearance/disappearance, offscreen keyboard selections, lost focus | Add 140–180 ms entry and 150 ms exit, keep the selected action visible, trap Tab within the dialog and restore the invoking element's focus. |

Normal shell entrances take 240 ms; controls use approximately 120–240 ms feedback. Pointer easing is time based so refresh rate does not change its feel. Reduced-motion CSS also reaches the setup shadow root.

## Before/after measurements

Instrumented Electron renderer, isolated fixture, 1280 × 820 window on this Retina Mac at approximately 120 Hz. Each row uses equal baseline/candidate sampling windows (1.4–2.4 seconds). Values are summed JavaScript animation-frame callback wall time, not total app CPU, GPU time or input latency.

| Scenario | Before (ms) | After (ms) | Reduction |
| --- | ---: | ---: | ---: |
| Setup idle | 734.4 | 96.3 | 86.9% |
| Unlock | 1179.6 | 375.6 | 68.2% |
| Home idle | 460.6 | 63.8 | 86.1% |
| Home pointer movement | 491.6 | 120.3 | 75.5% |
| Chapter switching | 542.1 | 55.9 | 89.7% |
| Studio idle | 478.9 | 63.8 | 86.7% |
| Reduced-motion idle | 423.4 | 11.5 | 97.3% |

The candidate had no sampled frame intervals above 33.5 ms and no recorded long tasks in these short runs. Baseline samples also had no such gaps, so these results demonstrate reduced work, not a proven improvement in worst-case frame rate. At 120 ms into a chapter change, candidate content was approximately 95% opaque, unblurred, with zero outgoing controls. The reduced-motion field remained unchanged. Animation callbacks drained to zero after the visibility test settled; the synthetic frame observer is excluded from that count.

Raw evidence: `baseline-report.json`, `candidate-report.json`, screenshots alongside them. The final setup-only follow-up shortened permission advance and added setup visibility suspension; it did not change the benchmarked background, chapter or main-shell paths. Timing measurements vary with device load and are not a universal FPS guarantee.

## Verification

- **18/18 interaction checks:** fast and rapid chapter navigation, editing keys, detail expansion/cleanup, live numeric hierarchy/update, command input/Tab/selection/focus, live reduced motion, cursor restoration, hidden animation shutdown and trusted pointer dragging of the lighting slider.
- **5/5 startup checks:** initial system reduced motion, cancelled hold, completed hold, static rig redraw on native resize, and re-enabling motion during setup.
- **Full setup smoke:** required-device gating, failed connection stays gated, all four choices, ready/launch, 38 px connected status strip, persisted detailed telemetry toggle, visible ASCII field; zero runtime errors.
- **Lighting/features smoke:** Session Customize lighting targets the selected heat profile; Apply to heat profile saves the complete configuration, activation restores it, custom source and unlink work. All 8 Studio and 9 Settings chapters remain interactive; zero runtime errors.
- **Structural preservation:** 728 existing functions/classes and all 3 native Electron JS/CJS files are byte-identical after formatting comparison/extraction, except for the explicitly audited renderer functions. Native Bluetooth, firmware, device and music plumbing is unchanged. Test probes are absent from the packaged renderer.

The harness uses isolated test data and a native API fixture. Actual Bluetooth hardware sessions, live microphone capture, prolonged thermal load, every artwork size and every display/GPU combination were not exercised. Hardware behavior is preserved structurally rather than claimed as physically tested.

The installed build is hash guarded and code-signature verified. `before-app.asar` and `before-Info.plist` retain the original rollback state.
