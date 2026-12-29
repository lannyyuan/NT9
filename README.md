# Virtual NT9 R6.4
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)

Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · Input / Custom 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 (UTC+8) · R6.4 · Mac M4 / Leo / Mi 8
Updated 2026-12-29 (UTC+8) · v6.4.0 · Release & USB setup

[English](README.md) · [简体中文](README.zh-CN.md) · [**v6.4.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.4.0/Virtual-NT9-6.4.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest)

Use a spare phone as a five-key controller for macOS or Leo (Linux). Open `/r6/` for the new Agent board. Tap Desktop to focus an available app, swipe a row for more terminals, or tap Restore to reopen a saved session. The previous layout remains at `/r6`.

[**Mi 8 · Agent board and session recovery**](docs/R6.4.md)

![NT9 C1.1 · Mi 8](docs/screenshots/r64-agent.png)

## Mac + Android USB

Install Node.js 24 or later, Xcode Command Line Tools and Android Platform-Tools. Extract the ZIP above and run the following in its root directory. First launch compiles the local helper.

```sh
node bin/nt9.mjs doctor
node bin/nt9.mjs start --usb --dry-run
```

Enable USB debugging, connect the phone and approve your Mac. In a second terminal run the following command.

```sh
adb reverse tcp:9909 tcp:9909
```

Open `http://localhost:9909/r6/` in Chrome on Android. Press `p` in the first terminal and enter the pairing code on your phone. Compare both numbers before pressing `y`. Dry run sends no real input. Press `q` and restart with `node bin/nt9.mjs start --usb` for live control. Replace 9909 if you configured another port.

## Controls and compatibility

- Agent supports Claude Code, Codex, Pi and DSH. Install tmux and the CLIs you use. Restore reads local archives on the selected host.
- Workspace edits desktop names. Magic Key runs custom shortcuts. Input provides a trackpad. Dictate uses the host’s configured hotkeys.
- [Mac setup and dictation](docs/HOWTO-Mac.md) · [LAN discovery](docs/R6-LAN.md) · [Leo / NeoDWM adapter](native/portable/README.md)
- Tested all four restores on Mac M4 with a Mi 8. Leo was checked for connectivity and session listing. The Linux adapter requires separate setup and has not been verified on general Linux desktops.

[R4 · Archive](https://github.com/lannyyuan/NT9/blob/82048dbf5c16b5f84c0f1d6109d863d1f7c647e0/README.md)
