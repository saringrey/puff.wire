# Consolidated Sessions

Working source: `SessionPanel.jsx` and `session.css`. This renderer was recovered from
`/Applications/greywire.app` because the available Peak Desktop source is older.

`node build.cjs` assembles the recovered renderer with Sessions and the separate main-menu work.
`node package.cjs` packages only paths present in the original application, restores the production
HTML entry point, and calculates the Electron ASAR integrity hash. Preview fixtures are excluded.

`original-app.asar` and `original-Info.plist` preserve the original application resources.

Verified in an isolated Electron preview: profile selection, draft name editing, Start/Boost/Stop
with stubbed device actions, curve arming and summary, editor controls, expandable telemetry.
No heating commands were sent to the physical device during testing.

The main Sessions overview replaces the three-column arrangement with four compact profile
cards and a single live session card. Editing, curves and history each occupy the same panel
when selected. Detailed telemetry is collapsed by default.
