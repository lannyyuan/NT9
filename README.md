# Virtual NT9 R6.5

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · Input / Custom 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 (UTC+8) · R6.4 · Mac M4 / Leo / Mi 8
Updated 2026-12-29 (UTC+8) · v6.4.0 · Release & USB setup
Updated 2026-12-29 (UTC+8) · Simplified setup and verification notes
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

Turn a spare phone into a five-key controller. Use the landscape keypad to restore agent sessions, switch workspaces, open apps, move the pointer and control dictation.

**Tested on** · ARM64 (macOS) · Intel x64 (Linux)

[Quick start](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="The Agent panel on the real English phone page, connected to a simulated Mac with sample sessions."> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="Workspace with reachable Spaces and the Back cell."> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="Magic Key with two apps and six phrases."> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="Full trackpad with remapped side keys"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="Dictation trackpad with four corner actions"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="Settings overview and microphone test entry."></pre>

[↔ Swipe sideways · Download interactive gallery](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · The [screenshots](#screenshots) use Playwright Chromium at 844×390 CSS pixels on loopback. USB-C is the page’s label for this connection. Wi-Fi is disabled in the fixture. No physical phone, system input or live microphone was used.

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## Install the Mac Host

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

Extract the ZIP and open its directory in Terminal, or clone the repository below. The first launch builds the native helper.

If the command-line tools are missing, run `xcode-select --install` first.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

In macOS **System Settings → Privacy & Security → Accessibility**, allow the terminal that starts NT9 and restart the Host after changing the permission. Use `doctor` to check permissions and available Spaces. Start with `--dry-run` to try the controls without Mac actions. Keep the Host terminal open.

## Connect the phone

### Android USB-C

Install Android Platform-Tools on the Mac. Enable USB debugging on Android, connect a data cable and approve this Mac on the phone. Start NT9 in one terminal, then run `adb reverse` in a second. Open `http://localhost:9909/r6/` in Android Chrome. Restore the forwarding after reconnecting the cable if needed.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi over HTTPS

Use the same trusted LAN. Use this route for iPhone with Safari, or for Android with Chrome. Replace the sample IP with your Mac’s private IPv4 address. `ipconfig getifaddr en0` can show it when Wi-Fi uses `en0`. Transfer only `.nt9/tls/nt9-ca.crt` to the phone. On Android, install it as a CA certificate. On iPhone, install the profile via **Settings → General → VPN & Device Management**, then enable full trust in **General → About → Certificate Trust Settings**. Open the HTTPS address printed by NT9. Regenerate the certificate and pair at the new address if the IP changes.

The command uses macOS OpenSSL to create the certificate and keeps the USB entry available with `--usb`.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth Low Energy

Add `--ble` to the Host start command and allow Bluetooth on the Mac if prompted. First load and pair the actual page over USB or HTTPS. On a Web Bluetooth-capable browser such as Android Chrome, open **Settings → Connection → Bluetooth**, select NT9 and approve any pairing prompts. Check `bluetooth` in `status` if discovery fails. BLE carries controls and optional audio. The page itself loads from USB or HTTPS, and a cached USB page can reopen offline. USB loss can hand off to a previously granted BLE peer when available. iPhone Safari uses HTTPS. [Connection details][connections]

To switch hosts, select a host in Connection, then choose a transport. USB takes priority when detected, followed by BLE. Select Wi-Fi manually. Pair each host separately. You can leave the USB cable connected to the first host.

## Pair and start

1. Open the QR link for the connection you are using, or enter the 8-character code on the phone. Press `p` in the Host terminal for a fresh code. It is single-use and expires after 120 seconds.
2. Compare the six-digit number on the phone and the Mac. Type `y` in the Host terminal if it matches, or `n` to reject. After pairing, pick the connection, microphone, theme and interface language as needed, then tap **Start**. Leave **Mac mic** selected for the first try.
3. Reopen the same browser address to reconnect. USB and HTTPS are separate origins and may have separate registrations. Only one phone page can control the Host at a time. Stop the dry run before restarting your chosen command without `--dry-run`. Test in a scratch document.

Terminal shortcuts include `s` for status and `q` to stop. To retire a phone, list devices and replace `DEVICE_ID` below with each old registration. `r` revokes all in the Host terminal. To remove NT9, stop it, remove its local state directory if no longer needed, and remove its phone CA and the terminal’s Accessibility grant if granted for NT9 alone.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## Use the five keys

| Key | Gesture and effect |
| --- | --- |
| **Agent** | Swipe a row to see more terminals. Tap Desktop to focus an open app, Next to cycle through terminals or Restore at the end of a row to reopen a saved session. |
| **Workspace** | Tap, then choose a reachable Space. Double-tap the key within 250 ms to go back. Cell 9 is **Back** when Space 9 is absent. Without direct Space shortcuts, use the left/right controls when available. Enable direct shortcuts under **Keyboard → Keyboard Shortcuts → Mission Control**. |
| **Magic Key** | Tap to show **Browser**, **Editor** and six phrases. Confirmed app activation opens its trackpad with six controls. Browser taps go back/forward, reload, focus the address, open or close a tab. Hold those controls to switch tabs, hard reload, copy the URL, open a window or reopen a tab. Editor controls undo, select all, copy, paste, insert a line break and save. |
| **Input** | Tap for the trackpad. Double-tap within 300 ms for the keyboard. Tap ⇄ to switch. On the trackpad, tap Back to return or hold it for 600 ms to send Esc. |
| **Dictate** | With Doubao’s `dual` mode, a short press toggles and a 500 ms hold is push-to-talk. Release to end a hold. The default config has no shortcut. Match the settings to the Mac dictation app. Undo · ⌥⌫ · Backspace · Enter |

**Trackpad** ↓ Back → Middle → Right → Left → Dictate

Hold Left and slide another finger to select. Lift and reposition that finger without releasing Left. Two fingers scroll. A stationary 450 ms hold also starts a drag.

**Magic Key 2/2** · Swipe left or tap the title for nine empty slots. Choose an app, shortcut or phrase in **Settings → Magic Key → Custom · 3×3**. Empty tiles do nothing. For a phrase, enter its text and then its phone label on the Mac. Only the label is shown on the phone.

**Agent setup.** The default pins are Claude Code, Codex and Pi, with a fourth lane that can change. Install the desired CLIs and tmux for launch/resume. Use `node bin/nt9.mjs config` to edit the Host config. NT9 records only confidently matched terminal positions, so unfamiliar windows or background tabs may not be reachable. [Recall details][recall]

## Set the two languages

- **Interface** follows the phone browser’s saved NT9 choice. Choose it on the pairing or setup page, or in **Settings → Advanced → General**. Page through three languages at a time. English is the default.
- **Phrases** follow the separate Host choice at **Settings → Advanced → Keys → Six phrases**. English is the default there too. The six buttons mean Fix & test, Progress, ACK, Agree, Review and CONT, in that order. Tap a phrase to type it. Hold for 500 ms to send it with Return. If the previous draft cannot be verified, the full phrase is typed again before Return. The small language code marks a mismatch with the interface. Tap a phrase in the settings panel to edit its text on the Mac, or save it blank to restore its default. [Language details][i18n]

Both selectors offer the same 11 languages.

## Set up dictation and audio

For the Mac mic, configure `dictate` in the Host config. Doubao `dual` uses `rightalt+space` and `rightcmd`. Other Mac modes are `toggle` (one shortcut), `startstop` (two shortcuts) and `hold` (push-to-talk only). A shortcut acknowledgment only reports dispatch. Check recording in the Mac app.

For the optional **phone mic**, use a browser with microphone capture and WebCodecs Opus. The Mac needs libopus, BlackHole 2ch and Doubao in `dual` mode for live routing. Select BlackHole 2ch inside Doubao, leaving the system default input and output alone. In **Settings → Test mic**, allow browser microphone access and run the 5-second meter test, then select **Phone** in Sound. Tap Dictate to start/stop, or hold and release. Keep the page visible. A session lasts up to about 149 seconds. To go back, choose **Mac** and restore Auto in Doubao. [Audio setup and evidence][mic]

<a id="screenshots"></a>

## Screenshots

1. [The Agent panel on the real English phone page, connected to a simulated Mac with sample sessions.](docs/screenshots/03-agent.png)
2. [Workspace with reachable Spaces and the Back cell.](docs/screenshots/05-workspace.png)
3. [Magic Key with two apps and six phrases.](docs/screenshots/06-magic.png)
4. [Full trackpad with remapped side keys](docs/screenshots/07-input.png)
5. [Dictation trackpad with four corner actions](docs/screenshots/09-dictate.png)
6. [Settings overview and microphone test entry.](docs/screenshots/10-settings.png)

## Tests and limits

[R6.4 · Mi 8](docs/R6.4.md) · [Agent](docs/screenshots/r64-agent.png) · [Restore](docs/screenshots/r64-restore.png) · [R4 · Mac M4][r4]

```sh
npm ci
npx --no-install playwright-core install chromium webkit
npm test
npm run test:server
node --test --test-concurrency=1 --test-skip-pattern='no clipping or scrolling in any view' test/ui/client.test.mjs test/ui/i18n.test.mjs
node docs/capture-screenshots.mjs
node docs/verify-readmes.mjs
```

The [capture script](docs/capture-screenshots.mjs) runs the checked-in client with test fixtures. The [documentation check](docs/verify-readmes.mjs) runs offline. Quick-start commands above are for an actual Mac setup. `npm run test:host` and `npm run test:live` can affect the foreground desktop and are for deliberate Mac testing. [Historical engineering guide (Chinese)][history]

## Credits and licenses

Thanks to the [ws][ws] maintainers for the bundled WebSocket server ([MIT license][ws-license]) and to [Playwright][playwright] for browser testing (Apache-2.0, development only). NT9 uses Node.js and macOS system frameworks. Android Platform-Tools, tmux, the agent CLIs, Doubao, libopus and BlackHole are separate optional tools or integrations. [Reuse notes][reuse]

NT9’s repository contains no project-wide license file. The bundled code keeps its upstream notice.

[r4]: docs/R4.md
[connections]: reports/R2-CONNECTIONS.md
[recall]: reports/R4-RECALL.md
[i18n]: reports/R4-I18N.md
[mic]: reports/PHONE-MIC.md
[history]: docs/engineering-guide-2026-12-28.zh-CN.md
[ws]: https://github.com/websockets/ws
[ws-license]: server/vendor/ws/LICENSE
[playwright]: https://playwright.dev/
[reuse]: reports/M1-host-and-reuse.md
