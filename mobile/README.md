# NT9 native clients · Android 13.3.9 / iOS 13.4

Created 2026-12-31 · Updated 2026-12-31 (UTC+8)

Updated 2026-12-31 20:51 UTC+8 · Build 13 capture confirmation
Updated 2026-12-31 21:47 UTC+8 · Build 13.1 device setup and BLE buffering
Updated 2027-01-02 15:49 UTC+8 · Platform-specific profiles and offline tests

## First use

Choose language and theme, select a host, then verify the route on the Ready page.
Use a data cable for USB. A failed switch keeps the selected host. The Back
action is explicit. Reconnecting never resumes microphone capture.

## One build path

Run commands at the Git root. Both apps package the R6 controls from
`client/index.html` and `client/r6.js`. iOS uses `mobile/bridge.js` and
`mobile/shared/Pairing.js`. Android uses `mobile/android/bridge.js` and
`mobile/android/Pairing.js`. Both use `mobile/shared/PhoneAudio.js`.

| Profile | Android slot | iOS slot | Automatic routes |
| --- | --- | --- | --- |
| M4 | 0, manual LAN 2 | 2 | Android USB then BLE, iOS BLE |
| Leo | 1, manual LAN 3 | 3 | Android USB then BLE, iOS BLE |
| Intel Mac | 5, legacy BLE 4 | 4 | USB on an enabled Android host, BLE |

Wi-Fi requires explicit selection. USB enrollment requires a verified local
mapping and host confirmation. OS Bluetooth pairing may also need approval.
Choose manual pairing for a four-digit code. iOS hides this field by default.
Keep private CA files under their ignored platform paths. See the
[build and profile notes](../docs/Leo-Android-13.3.9.md).

Keep the configured HTTPS origins stable across updates. Changing an origin
changes the WebView identity store. The optional ignored file
`mobile/hosts.local.json` is an array of two HTTPS origins ordered M4, Leo.
Its defaults are `["https://mac-m4.local:9910","https://leo.local:9909"]`.
Use hostnames covered by the hosts' trusted certificates.

## Verification

Use Node 22 or later, the project dependencies, and Playwright Chromium and
WebKit. From the repository root run `npm test`, `npm run test:server` and
`npm run test:mobile`. The last command regenerates both bundles and exercises
the same pairing, host retention, audio packet, hold and tap cases across clients.
Run `python3 test/portable/leo-mic-route.py` for the Leo audio adapter.
Mock radio and encoder tests cannot verify a physical microphone or speech
recognition. Check both directions between Phone Mic and host input on an
unlocked desktop, including a host already on BlackHole without a restore file.

On macOS run `bash mobile/ios/tests/host-selection.sh` and
`bash mobile/ios/build.sh iOS`. For local signing supply DEVELOPMENT_TEAM in
the ignored file `mobile/ios/LocalSigning.xcconfig`. Android uses JDK 17, SDK 34
and build-tools 33.0.2. Run `bash mobile/android/build.sh` with the existing
development keystore in `mobile/build/android/debug.jks`. Set
`NT9_KEYSTORE_PASSWORD` for a nondefault development password. Check the signing
certificate before an in-place upgrade. Never uninstall to resolve a mismatch.

## Desktop adapters

The Intel package copies the same server, client and CLI files used on Apple
Silicon. The packager verifies them byte for byte. The macOS helper verifies
Doubao's selected input with Accessibility before acknowledging the switch.
Leo uses its own PipeWire adapter. Both retain existing device registrations.
