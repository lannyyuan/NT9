# NT9 Android 13.3.9 and Leo
Created 2027-01-02 14:13 UTC+8

## Build and local data

Run commands from the Git root. The Android sources are under `mobile/android`. Run `node mobile/bundle.mjs android` to build the six profiles. Slot 4 preserves the old Intel identity. New Intel USB connections use slot 5. The Android bridge and pairing sheet are versioned separately from the iOS 13.4 versions. Keep the existing signing key in `mobile/build/android/debug.jks` and use `bash mobile/android/build.sh` on the build Mac. Preserve the installed app's identity and signing certificate during upgrades.

For private LAN builds keep `mobile/hosts.local.json` unchanged. It contains the two HTTPS origins for M4 and Leo, in order. Use the same local schema as iOS for `mobile/android/wifi.local.json`. Entries 2, 3 and 4 correspond to M4, Leo and Intel. Each entry holds a host and port in `host` and a base64 DER public CA in `ca`. The builder scopes each anchor to its own hostname. Without this file no private CA is packaged. Keep local configuration, APKs, signing material, pairing state and logs out of Git.

## Leo desktop services

The runtime root is `~/.local/opt/nt9-r5`. Install the launcher, session watcher, dictation supervisor and microphone adapter together. The supervisor needs Python 3 with PyYAML and Linux pidfd support. The user units in `bin/` and both files in `bin/nt9-leo.service.d/` belong under `~/.config/systemd/user/` with the same relative names. Preserve `~/.config/nt9/leo.env`, `.nt9/leo/portable-live` and `.nt9/leo/tls`. The path unit waits for the desktop. The session watcher stops only its NT9 process when that desktop exits.

Merge [the example](../config/leo-host.example.yaml) into `~/.config/ana/host.yaml`. Verify the executable and the PipeWire capture application's binary name. A replacement must support the configured toggle key. Verify it separately before changing the live host. Run `bin/nt9-dictation status` from the active graphical session. NT9 checks both application state and actual capture. The user service retries after six seconds with a limit of five starts per 90 seconds.

## Acceptance on 2027-01-02 (UTC+8)

The Mi 8 disconnected from USB at 14:04:28 and Leo reported BLE ready at 14:04:32. BLE was ready again at 14:05:48. Typeless confirmed capture start and stop, with a completed 23-character result. The operator confirmed visible keyboard input. The monitor recorded no separate key event. The 262-frame phone microphone sample with zero missing packets used Wi-Fi. Phone microphone streaming over BLE remains unverified. One earlier USB forwarding interruption triggered Android GATT 133 and recovered after about 11 seconds. A five-second bound is still unproven.
