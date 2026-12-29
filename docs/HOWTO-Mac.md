# Virtual NT9 R6.4 · Mac Host Setup and Dictation Hotkeys
Created 2026-12-29 (UTC+8)
Updated 2026-12-29 (UTC+8) · English edition
Updated 2026-12-29 (UTC+8) · v6.4.0

Start with **Android over USB and the Mac microphone**. The phone controls dictation while the Mac or a headset connected to it captures your voice. Test in a blank document before trying phone audio.

## 1. Prepare the Mac

Use an Apple Silicon Mac with Node.js 24 or later and Xcode Command Line Tools. Android USB also requires Android Platform-Tools. Unzip **Virtual-NT9-6.4.0.zip** and open Terminal in the folder containing `bin`, `server`, `client` and `native`. The Host compiles its native helper on first use. Basic controls work without installing npm dependencies.

```bash
node --version
xcode-select -p
node bin/nt9.mjs config
node bin/nt9.mjs doctor
```

If the developer tools are missing, run `xcode-select --install`. Homebrew users can install missing dependencies with `brew install node` and `brew install --cask android-platform-tools`.

In **System Settings → Privacy & Security → Accessibility**, allow the terminal app that starts NT9. Reopen the terminal, return to the project folder and run the doctor command again. Check accessibility and keystroke permissions. For direct desktop switching, enable the “Switch to Desktop” shortcuts in **Keyboard → Keyboard Shortcuts → Mission Control**. Test each shortcut on the Mac keyboard first.

## 2. Pair over USB and enable live control

Enable USB debugging on Android, connect a data cable and approve the Mac on the phone. In Terminal A, start a dry run and leave it open.

```bash
node bin/nt9.mjs start --usb --dry-run
```

In Terminal B, check that the phone is listed as `device` and forward the port. With multiple devices, insert `-s SERIAL` after `adb` in the second command.

```bash
adb devices
adb reverse tcp:9909 tcp:9909
```

1. Open `http://localhost:9909/r6/` in Chrome on Android. This address works through the USB tunnel. Dry-run mode does not send input to the foreground app.
2. Press **p** in Terminal A. Enter the eight-character code on the phone within 120 seconds. Compare the six digits shown on both devices. Press **y** only if they match. Otherwise press **n**.
3. Choose **Mac** as the microphone. Keep using the same browser and address to reconnect.
4. Press **q** in Terminal A to stop the dry run. Start live control in that terminal.

```bash
node bin/nt9.mjs start --usb
```

In Terminal B, run `node bin/nt9.mjs status`. Check that `dryRun` is false and `active` identifies the phone. Focus a blank document before testing. Avoid shells and chat windows.

## 3. Configure Doubao dictation

Enable the Doubao input method on the Mac and select it as the current input source. In Doubao’s shortcut settings, configure the first three bindings below. Test each with the physical keyboard before configuring NT9.

| Action | Mac shortcut | Phone gesture |
| --- | --- | --- |
| Continuous dictation | Right Option + Space | Tap Dictate to start, then tap again to stop |
| Push to talk | Right Command | Hold Dictate for at least 500 ms and release to stop |
| Smart cleanup | Right Option + Backspace | After dictation ends, tap the cleanup corner while Doubao is running and selected |
| Line break | Shift + Return | Tap the line-break corner. The foreground app determines the result |

**Dictation is off by default.** Run `node bin/nt9.mjs config` to print the active configuration path. It defaults to `.nt9/config.json` inside the project. If you set `NT9_HOME`, use the printed path. Leave `config/default.json` unchanged.

Stop recording first. Run the following block from the project root. It updates only the top-level `dictate` setting, validates the configuration and backs up the original file before writing.

```bash
node bin/nt9.mjs config
node --input-type=module <<'NODE'
import fs from 'node:fs';
import {userConfigPath,validate} from './server/config.mjs';
const file=userConfigPath();
const cfg=JSON.parse(fs.readFileSync(file,'utf8'));
cfg.dictate={mode:'dual',hotkey:'rightalt+space',holdHotkey:'rightcmd'};
const errors=validate(cfg);
if(errors.length) throw Error(errors.join('\n'));
const backup=file+'.bak-'+Date.now();
fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL);
fs.writeFileSync(file,JSON.stringify(cfg,null,2)+'\n');
console.log('Backup',backup);
NODE
node bin/nt9.mjs doctor
```

Look for `dual rightalt+space rightcmd` on the Dictate line. A running Host reloads valid changes and keeps its previous settings if validation fails. Dual mode requires **Right Command** for push to talk. Right Control cannot substitute for it.

NT9 sends the cleanup shortcut separately. Confirm the Doubao binding using disposable text because Option + Backspace can delete a word. Finish dictating before cleanup. The green dot indicates connectivity. The microphone icon tracks dictation. Check the actual transcript on the Mac.

### Other dictation apps

Replace the `cfg.dictate=...` line above with **one** line below. In order, these select toggle, separate start and stop, hold only, or disabled. F5 and F6 are examples. Check that your app receives the keys without a system shortcut taking precedence.

```javascript
cfg.dictate={mode:'toggle',hotkey:'f5'}
cfg.dictate={mode:'startstop',hotkey:'f5',stopHotkey:'f6'}
cfg.dictate={mode:'hold',hotkey:'rightcmd'}
cfg.dictate={mode:null,hotkey:null,stopHotkey:null}
```

For common combinations, write modifiers first, for example `ctrl+shift+space`. The doctor command checks shortcut syntax. Verify that the target app starts and stops recording.

## 4. Use the phone microphone (optional)

1. Install libopus and BlackHole 2ch on the Mac. For libopus with Homebrew, run `brew install opus`. Use the official BlackHole 2ch installer. Restart the NT9 Host in live mode with the dual configuration above.
2. Select **BlackHole 2ch** as the microphone in Doubao only. Leave the Mac’s system input and output unchanged.
3. Use a browser that supports microphone capture and WebCodecs Opus. Open **Settings → Test mic**, allow microphone access and speak for five seconds. Changing frame counts and peak levels confirm audio reached the Mac decoder. They do not confirm transcription.
4. Select **Phone** in Sound. Keep the page visible. In a blank document, tap Dictate, speak a sentence and tap again. Check the first and last words, then try push to talk. Sessions last up to about 149 seconds. Restart recording manually after a disconnect.
5. To switch back, select **Mac** in NT9 and restore automatic input detection or your preferred headset in Doubao.

## 5. Wi-Fi, Bluetooth and controls

- **Wi-Fi and iPhone Safari** use HTTPS on a trusted LAN. Replace the sample IP with your Mac’s private address. Run `node bin/nt9.mjs cert 192.168.1.20`. Stop the old Host and run `node bin/nt9.mjs start --lan 192.168.1.20 --usb --ble`. Verify the certificate source and install only `.nt9/tls/nt9-ca.crt` on your own phone. Never share private keys. Open the printed HTTPS address. USB and HTTPS may require separate pairing.
- **Bluetooth** requires the Host’s `--ble` flag. Load and cache the page over USB or HTTPS first. In Android Chrome, open **Settings → Connection → Bluetooth**, select NT9 and confirm any system prompts. Bluetooth carries controls, status and optional audio. You may need to select the device again if permission expires.
- **Magic Key** opens nine custom slots when you swipe left. In **Settings → Magic Key → Custom · 3×3**, assign an app, shortcut or phrase. Enter phrase text and its label on the Mac. Tap to type or hold for 500 ms to include Return. If NT9 cannot verify an existing draft, it may type the entire phrase again. Check the foreground window before sending.
- **Workspace** returns to the last Space with a double-tap within 250 ms or the Back tile when slot nine is free. **Input** opens the trackpad with one tap or the keyboard with two taps within 300 ms. Hold Left and move another finger to select text. Tap Back to exit.

## 6. Troubleshoot and roll back

| Symptom | What to check |
| --- | --- |
| Paired but keys do nothing | Check dryRun and active with status. Check Accessibility with doctor. Focus an editable field outside password prompts. |
| Mic icon changes but no text appears | Try the physical shortcuts. Check the active input method, microphone permission and Doubao input device. Stop dictation before checking the transcript. |
| USB stops working after reconnecting | Confirm adb lists the phone as device, repeat port forwarding and check port 9909, browser address and other connected tabs. |
| Moving to a new build | Stop the old Host and keep its folder. A new folder starts with separate state. To reuse it, set NT9_HOME to the absolute path of the previous state directory. Run only one Host. |

Stop the service with `node bin/nt9.mjs stop`. To roll back, copy the printed backup over the active config.json and rerun doctor. Keep .nt9, private keys, paired-device records and personal phrases out of release archives.
