# NT9 native clients · Build 12

Created 2026-12-31 · Updated 2026-12-31 (UTC+8)

## One build path

Both apps package the R6 controls from `client/index.html` and `client/r6.js`.
Edit pairing and reconnect behavior in `mobile/shared/Pairing.js`, phone audio
capability checks in `mobile/shared/PhoneAudio.js`, and the radio adapter in
`mobile/bridge.js`. The iOS shell loads the common audio module as a WebKit
resource. Android loads it inside the bundled page. Swift and Java handle OS
permissions, lifecycle, BLE writes, and persistence of the last verified profile.

| Profile | Android slot | iOS slot | Automatic routes |
| --- | --- | --- | --- |
| M4 | 0, manual LAN 2 | 2 | Android USB then BLE, iOS BLE |
| Leo | 1, manual LAN 3 | 3 | Android USB then BLE, iOS BLE |
| Intel Mac | 4 | 4 | BLE |

Only a deliberate user action can start Wi-Fi. An empty pairing request needs
a host-initiated BLE pairing window and matching host confirmation. Manual codes
have four decimal digits, including leading zeros. Commit the selected host
only after the authenticated ready message. Recover the last working host on
a failed switch. Never resume microphone capture on reconnect.

Keep the configured HTTPS origins stable across updates. Changing an origin
changes the WebView identity store. The optional ignored file
`mobile/hosts.local.json` is an array of two HTTPS origins ordered M4, Leo.
Its defaults are `["https://mac-m4.local:9910","https://leo.local:9909"]`.
Use hostnames covered by the hosts' trusted certificates.

## Verification

Use Node 22 or later, the project dependencies, and Playwright Chromium and
WebKit. From the repository root run `npm test`, `npm run test:server` and
`npm run test:mobile`. The last command regenerates both bundles and exercises
the same pairing, rollback, audio packet, hold and tap cases across clients.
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
