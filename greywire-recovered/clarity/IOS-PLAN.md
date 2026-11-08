# grey.wire for iOS — implementation plan

Build a native SwiftUI interface backed by Core Bluetooth. Keep the desktop visual identity, heat-profile lighting assignments and compact controls, but design the interaction around a thumb, readable type and predictable connection state. Start with a physical-device prototype before investing in the full UI.

## 1. Prove connectivity and distribution first

Port the existing BLE protocol into a small Swift module: discovery, authentication, characteristic decoding, serialized commands and telemetry. Reuse the desktop protocol fixtures as shared JSON test vectors. Validate on a real Peak and iPhone: connection, interruption, reconnect, profile reads, start/stop, temperature updates and disconnect during heating. The device must remain authoritative; reconnect must never replay a heating command.

Investigate distribution before committing to an App Store launch. Apple's guideline 1.4.3 restricts apps encouraging tobacco/vape consumption; acceptance of this companion app cannot be assumed. Document its actual functionality and pursue an honest review/distribution decision. Do not disguise features. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/).

Deliverable: a working native device-control prototype and a documented distribution decision.

## 2. Build the essential phone flow

Use three bottom tabs: Device, Profiles, Studio. Put Settings behind a clear toolbar button. Device shows connection, temperature and one primary action; while heating, Stop is always visible. Center the rig artwork above the controls. Keep battery and chamber visible on touch devices; do not port mouse-idle hiding. Put detailed telemetry in an expandable section.

Setup should be a short Connect screen with optional alerts requested when useful. Ask for Bluetooth at the connection action. Retain one restrained unlock moment, skippable after the first successful setup. Support Dynamic Type, VoiceOver, safe areas, minimum 44-point targets, reduced motion and strong contrast. Avoid gesture-only actions.

Deliverable: connect → select profile → heat → stop, usable one-handed on small and large iPhones.

## 3. Bring over lighting without desktop assumptions

Port preset generation, palette editing and saved profile-to-lighting associations. Include Apply to heat profile in Studio and Customize lighting on the session/profile screen. Use a versioned Codable model with explicit migration and export/import JSON so desktop and iOS can exchange settings later without requiring a cloud account.

Treat music features separately: iOS cannot be assumed to offer desktop-style unrestricted system-audio capture. Start with presets, imported artwork and an explicitly authorized microphone mode if wanted. Prototype any MusicKit integration against the real entitlements and API capabilities before promising parity. Keep desktop screen capture and firmware workflows out of the initial phone release; firmware support needs its own device/vendor validation.

Deliverable: lighting preview matches the physical LEDs; the selected profile restores its saved lighting and the previous scene returns afterward.

## 4. Make motion efficient and lifecycle-safe

Render the dither field in one Canvas/Metal surface behind dark readable control surfaces. Aim for 60 fps during interaction, reduce decorative cadence when idle, and stop decorative rendering when the app is backgrounded. The title's pointer wake becomes a small touch response; no hover dependency. Keep launch feedback brief and haptics optional. Honor system Reduce Motion and low-power state.

Use Core Bluetooth state restoration and only the background modes the app actually needs. Do not assume background execution is unlimited or guarantee timely UI timers while suspended. Reconcile session state from device telemetry on return. [Apple background processing guide](https://developer.apple.com/library/archive/documentation/NetworkingInternetWeb/Conceptual/CoreBluetooth_concepts/CoreBluetoothBackgroundProcessingForIOSApps/PerformingTasksWhileYourAppIsInTheBackground.html). Evaluate newer Live Activity capabilities against the chosen minimum iOS version as a later enhancement. [Core Bluetooth documentation](https://developer.apple.com/documentation/corebluetooth).

Deliverable: Instruments traces for animation, energy and allocations; no sustained decorative rendering while backgrounded.

## 5. Validate before expanding

Test physical disconnects, permission denial, Bluetooth off/on, force quit, phone lock, stale telemetry, rapid repeated taps, changed profiles and lost notifications. Verify start/stop commands are serialized and never duplicated by view recreation. Test readable content at larger text sizes, VoiceOver navigation and reduced motion. Run extended real-device sessions to measure battery use and thermal behavior.

Release the core control flow first. Add rich artwork, optional music features and Live Activities only after the BLE lifecycle and distribution path are proven. No fixed delivery dates until the first hardware spike resolves protocol and platform constraints.
