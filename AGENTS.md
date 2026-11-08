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

The current installed layer is `greywire-recovered/free-rework/` (2026-11-07). Read its README before UI changes or packaging. It reworks the "free your peak" launch: the splash wordmark layers BEHIND the globe, the globe is a sparser chained-cage grid (60 bars, not the old 78-step tile field), lightning is white instead of purple, and the gate is a lowercase bold "free your peak" on the left with a centre press-and-hold START that fills with a conic charge and "three clicks to freedom" on the right (no gate sound toggle). Setup is 3 permissions + ready (Device access permission, Audio reactivity merging music+album with both grants, alerts) in an almost-transparent blurred glass card, with checkmarks on the ready screen and the Ready? headline bound to the Code face. Lighting Studio consolidates to ≤3 rail categories (Audio / Effects / Peak) with the album art moved to the right of Start listening; the clicking sfx fires on click only, not hover; and the Sessions "Edit profile" toolbar becomes a sub-menu that renders above the main Devices/Session/Lighting/Settings nav. The install archive sha256 is `4157c3a855aa6f431035e521ee633343e38970444f549f555632de28cd17f48f`. Capture the installed archive again for future work.

The prior installed layer is `greywire-recovered/code-font/` (2026-11-07): binds the splash `puff` / `wire` wordmark to the supplied Code face (byte-identical to the bundled `Code-BVqq9hAP.ttf`) in both the document and the intro shadow stylesheet, fixing a shadow-root fallback to system sans. Read its README before packaging. It builds on the sim-cooldown layer below.

The prior installed layer is `greywire-recovered/sim-cooldown/` (2026-11-07): split splash wordmark (puff / wire around the model), removed top-center intro wordmark, left-side "four clicks to freedom", "Scroll" cue, freely browsable setup with Connect later / Try simulator, a safe in-memory simulator (labelled chip, battery selector, Exit), low-battery pre-heat warning (default 20%, confirm-again override) and a configurable cooldown reminder (default 60s, not a safe-to-touch signal). Read its README before packaging. The simulator is renderer-local and non-persistent; the driver factory still honours `__GREYWIRE_TEST_DRIVER__` first. Setup gating tests in `smoke`/`setup-narrow` were updated for the browsable Bluetooth tier. Capture the installed archive again for future work.

The prior installed layer is `greywire-recovered/puff-wire/` (2026-11-07): the product rename to puff.wire across renderer copy, pixel wordmark, native bundle/helpers/plists, package identity, and the app icon (pixel rig mark, `puffwire.icns`, also at `peak-desktop/build/icon.icns` for electron-builder). Read its README before packaging. Internal ids stay stable on purpose: `greywire-intro`, `greywire:*` events, `peak.*` storage keys, the watch-bridge hello name, and the userData folder `Peak Desktop` (main.js migrates to the oldest existing folder — do not "fix" this). The pre-rename bundle is retained at `puff-wire/rollback/grey.wire.app`. Run `build.cjs`, `verify.cjs`, `stage-bundle.cjs` and `install.cjs` with plain `node`; under Electron they run in GUI mode and a failing child verify leaves a modal alert that never exits. Behavior harnesses (`rename-test`, `smoke`, `smoke-lighting`, `polish-test`, `quality`, `setup-narrow`, `setup-motion`) run with the repo Electron and `ELECTRON_RUN_AS_NODE=` as documented in ui-typography. `greywire-recovered/puff-rename/` is an abandoned, unpatched earlier capture; ignore it.
