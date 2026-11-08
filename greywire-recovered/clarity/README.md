# Clarity and color restoration

Current renderer layer, captured from the installed app on 2026-11-06. Builds on the actual current archive, preserving motion improvements and newer features. Run build.cjs, verify.cjs, clarity-test.cjs and the setup/lighting smoke harnesses before install.cjs. Electron harness invocation is documented in ../motion-audit/README.md. The installer retains rollback files, checks the installed archive has not changed and verifies signing.

Changes: remove global grayscale; restore semantic colors; retain/tint the dither animation; protect text with shadows and dark surfaces; replace setup headline glyph layout with readable text; center Device content; remove offline instructional copy; hide Device telemetry after 2.2 seconds idle and show it on pointer/keyboard activity; add localized pixel displacement to grey.wire; style the heating action with a cyan animated electrical border. Reduced-motion preferences stop the border and title wake.

The title adapts the attachment's pointer-displacement concept locally. The supplied full-page field and pink theme were not applied because the user explicitly requested keeping the existing background.

See IOS-PLAN.md for the requested native iOS plan. Hardware tests use fixtures; no physical heating session was performed.
