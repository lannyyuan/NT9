# NT9 iOS 13.4

The iOS client keeps independent identities for M4 (slot 2), Leo (3) and Intel (4). Choose Bluetooth or Wi-Fi in Connection. An unsuccessful switch keeps the selected host. Manual pairing is available on request.

## Build

Keep the original app identifier, signing identity and per-host origins when upgrading. Preserve the two existing HTTPS origins in `mobile/hosts.local.json` in M4, Leo order. Slot 4 keeps its stable local WebKit origin even when using Wi-Fi.

For Wi-Fi, create `mobile/ios/wifi.local.json` locally. Use a JSON object keyed by "2", "3" and "4". Each value has a `host` field such as `mac-m4.local:9910` and a `ca` field containing the base64-encoded DER of that host's public CA certificate. The first two endpoints must match the origins above. Never include private keys. Omitting this file builds without native Wi-Fi destinations.

Run `node mobile/bundle.mjs ios` from the repository root before using Xcode. This generates the Swift source and the three pages under `mobile/build/ios`. Run `bash mobile/ios/build.sh iOS` for an unsigned arm64 build and preflight. Signing and device installation are separate steps. Keep generated files and all local configuration outside version control.

## Connection checks

An iPhone 13 reached the authenticated ready state on Bluetooth and Wi-Fi for each of the three hosts. This covers transport selection and authentication only. Audio and dictation require separate verification.
