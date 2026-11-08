# Startup intro

The 3D Peak Pro startup sequence (chrome tile shell, click-and-hold shatter, scroll-through permission tiers).
It replaces greyWIRE's old welcome splash; the rest of the app is unchanged.

- First launch: full setup. Four tiers apply greyWIRE's real permissions through its own stores:
  Bluetooth (`mockMode`), Notifications (`notify` + macOS prompt), Music sync (`musicAllowed`, system audio),
  Album colours (`albumAllowed`).
- Later launches: a short splash that shatters on its own. Any key or click skips it; `[Run setup again]` reruns setup.
- Colours come from greyWIRE's saved palette (`peak.settings` → `palette.accent`), sound follows its volume / sound pack.

How it is wired:
- `src/` builds to one self-contained classic script (`node build.cjs`), mounted in a shadow root so its styles
  never touch the app. A capturing key guard keeps app shortcuts (Space heats) from firing while it is on screen.
- `session-redesign/build.cjs` calls `patchRenderer` (swaps `U5` for a bridge that hands the intro `te`, `ee`, `kn`,
  `Xe`, `Bx()` and `onLeave`) and `patchHtml` (adds the script tag after the renderer's module tag).
- Then package and install as usual: `node main-menu/package.cjs`, `node main-menu/install.cjs`.

`before-intro/` holds the app archive and Info.plist from before the intro was installed. To roll back, copy them
into `/Applications/greyWIRE.app/Contents/` and run `codesign --force --deep --sign - /Applications/greyWIRE.app`.
