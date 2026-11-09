<!-- trail:start -->
## Trail — repo context graph

This repo is indexed in `.trail/cache/`: small linked markdown nodes that explain each
system and carry exact file:line spans, kept in sync with the code through git.

For ANY task here — understanding how something works, finding where code lives,
or scoping a change — get context from the graph before grepping or opening
source files. Re-ask freely (it's cheap) and reuse literal identifiers you
already have (symbol, error string, file name) as the query. New to this repo?
Run `trail map` first — a token-budgeted orientation (dir clusters, hubs,
hotspots), no LLM, no key.

- Run `trail ask "<your question>" --source` → ranked nodes with the relevant
  code spans inlined (each hit's ≤8-line crux by default; `--full` for whole
  definitions when the crux isn't enough). Match the tool to the task shape:
  for understanding or editing, the top node IS the answer — cite its
  `covers:` file:line spans and edit straight from `--source`. For
  exhaustive tasks ("every occurrence / every caller of this pattern"), ranked
  results are top-N, not complete — run `trail grep "<literal>"` instead
  (exhaustive over indexed files, grouped by enclosing symbol), falling back
  to raw `grep -rn` only for unindexed files.
- `trail skeleton <file>` → every definition's signature + span, ~10× cheaper
  than reading the file; use it to skim an API surface.
- `trail callers <symbol>` gives precomputed, exact edges — who calls this.
  Add `--direction out` for what it calls, or `--depth N` to walk
  transitively for the full blast radius. For structural questions, skip
  ranking and use this directly.
- Or browse: `.trail/cache/INDEX.md` lists every node; follow the links.
- Monorepos and folders of multiple repos rank fairly across sub-projects —
  hits carry `[scope/]` labels naming which one they're from. Narrow with
  `trail ask "<task>" --in <scope>/` once you know where you're working.

If a returned span is truncated ("+N more lines"), open the file at that exact
range before finalizing. Only open source files when a node genuinely lacks a
needed detail, and then at the exact file:line the node points to — never
re-read whole files.

After big code changes, refresh the graph with `trail build` (deterministic,
no API key, $0).
<!-- trail:end -->

## puff.wire app build context

The installed app is `/Applications/puff.wire.app` (bundle id `dev.puffwire.app`), renamed from grey.wire on 2026-11-07 by `greywire-recovered/puff-wire/`. It is newer than `peak-desktop/src`. Its current presentation and features are maintained through the recovered renderer build in `greywire-recovered/`. Do not reinstall an older checkout or archive to change the UI: capture the installed `app.asar` first, then apply the change to that version.

Preserve the approved minimal presentation (monochrome ASCII plasma, distilled copy, compact setup, 38px status strip with optional detailed telemetry), chapter navigation, startup lightning, and heat-profile lighting assignment/Session shortcut. The latest animation work is in `greywire-recovered/motion-audit/`; read its README and verification scripts before changing motion or packaging the app. Older `minimal-restore` and `monochrome` builds are historical layers and do not include the latest motion fixes. Use a hash-guarded install, retain a rollback archive/plist, and verify both renderer behavior and signing.

The latest color/readability, electric launch, idle telemetry and pointer-title work is in `greywire-recovered/clarity/`, built on a fresh installed archive after motion-audit. Read its README before packaging. It intentionally restores functional colors while keeping neutral chrome. The requested iOS draft is `greywire-recovered/clarity/IOS-PLAN.md`.

The latest installed UI/typography layer is `greywire-recovered/ui-typography/` (2026-11-07). Read its README before UI changes or packaging. The user authorized restoring the newer approved ui-clean renderer over the older installed archive, then polishing it. This layer retains the real pre-task rollback archive/plist, preserves every non-renderer file, and includes the latest rem-based text sizing, motion/hover guards, and narrow/zoom layouts. Capture the installed archive again for future work; older installers are historical.

The current installed layer is `greywire-recovered/win-port/` (2026-11-08), built on release-grid. It is a platform-neutrality patch, not a visual change: Windows gets `titleBarStyle: 'hidden'` + `titleBarOverlay` (hiddenInset is macOS-only and would leave no way to close the window), the tray title moves into the tooltip off-macOS, loopback screen audio is requested only on darwin, and the Settings rail/copy becomes `System`/`System tray` with the Dock-icon toggle hidden where it does nothing. It is installed on macOS too, so both platforms share one `app.asar` (`6e6dfe74642e41dd69811429e5dfbbf85c115197a4f7b19db060538635af0608`); `verify.cjs` evaluates the real BrowserWindow options literal on both platforms to prove the macOS frame is unchanged. Read its README before packaging.

Distribution: `release-grid/package-mac.cjs` builds the Apple Silicon and Intel `.app` bundles by copying the installed app and swapping only the architecture-specific Electron runtime, never rebuilding from `peak-desktop` source (that would ship the pre-rename identity and lose every layer). `win-port/package-win.cjs` builds the portable Windows x64 zip the same way, from Electron 45.2.1 win32-x64, checking PE machine fields. All runtimes are downloaded from Electron's GitHub releases and checked against the published SHASUMS256. Outputs land in each layer's gitignored `downloads/`. No native modules exist anywhere, which is why runtime substitution is legitimate. **No Windows machine has ever run the Windows build** — the README lists what is macOS-only and what still needs a real Windows pass.

The prior installed layer is `greywire-recovered/release-grid/` (2026-11-07). Read its README before UI changes or packaging. The splash has no centre control: pressing anywhere advances the gate and starts charging in one gesture, `press&hold` breathes at centre bottom over a charge meter, and the scene canvas is now switched on during `gate` so the chained rig is actually visible. Fragments are joined by lat/long cage lines drawn into the intro's 2D fx canvas (3D `LineSegments` is tree-shaken out of the shipped bundle) that tighten while charging and snap outward on release. Permission titles are lowercase (`device access`, `audio reactivity`, `dab ready notification`), `connect` is a small blacked-out pill with light moving inside, `simulator` is plain text, and `three clicks / to freedom` renders only on permission steps in the Code face. The Settings Sound category is gone and the default pack is forced at both read sites; the rail is 176px with a shader on the selected chapter; nine new settings replace previously hardcoded values (boost push/hold, warm swab target/hold, end warning, brightness ceiling, field density, field frame rate, telemetry rate). The cursor keeps `mix-blend-mode:difference` but is dithered and animated. Frame time was measured against `free-rework` and is unchanged (`p50 8.3ms`, already at the refresh cap) — see the README before claiming a perf win.

The prior installed layer is `greywire-recovered/free-rework/` (2026-11-07): white intro lightning, the wordmark layered behind the globe, a sparser chained-cage grid, a lowercase "free your peak" headline with centre press-hold core and "three clicks to freedom" on the right, a 3-permission glass setup flow with ready-screen checkmarks and a Code-face Ready headline, Lighting Studio consolidated to Audio/Effects/Peak, click-only sfx, and the Sessions toolbar as a sub-menu above the bottom navigation. Its centre hold core and gate freedom copy were replaced by release-grid.

The prior installed layer is `greywire-recovered/code-font/` (2026-11-07): binds the splash `puff` / `wire` wordmark to the supplied Code face (byte-identical to the bundled `Code-BVqq9hAP.ttf`) in both the document and the intro shadow stylesheet, fixing a shadow-root fallback to system sans. Read its README before packaging. It builds on the sim-cooldown layer below.

The prior installed layer is `greywire-recovered/sim-cooldown/` (2026-11-07): split splash wordmark (puff / wire around the model), removed top-center intro wordmark, left-side "four clicks to freedom", "Scroll" cue, freely browsable setup with Connect later / Try simulator, a safe in-memory simulator (labelled chip, battery selector, Exit), low-battery pre-heat warning (default 20%, confirm-again override) and a configurable cooldown reminder (default 60s, not a safe-to-touch signal). Read its README before packaging. The simulator is renderer-local and non-persistent; the driver factory still honours `__GREYWIRE_TEST_DRIVER__` first. Setup gating tests in `smoke`/`setup-narrow` were updated for the browsable Bluetooth tier. Capture the installed archive again for future work.

The prior installed layer is `greywire-recovered/puff-wire/` (2026-11-07): the product rename to puff.wire across renderer copy, pixel wordmark, native bundle/helpers/plists, package identity, and the app icon (pixel rig mark, `puffwire.icns`, also at `peak-desktop/build/icon.icns` for electron-builder). Read its README before packaging. Internal ids stay stable on purpose: `greywire-intro`, `greywire:*` events, `peak.*` storage keys, the watch-bridge hello name, and the userData folder `Peak Desktop` (main.js migrates to the oldest existing folder — do not "fix" this). The pre-rename bundle is retained at `puff-wire/rollback/grey.wire.app`. Run `build.cjs`, `verify.cjs`, `stage-bundle.cjs` and `install.cjs` with plain `node`; under Electron they run in GUI mode and a failing child verify leaves a modal alert that never exits. Behavior harnesses (`rename-test`, `smoke`, `smoke-lighting`, `polish-test`, `quality`, `setup-narrow`, `setup-motion`) run with the repo Electron and `ELECTRON_RUN_AS_NODE=` as documented in ui-typography. `greywire-recovered/puff-rename/` is an abandoned, unpatched earlier capture; ignore it.
