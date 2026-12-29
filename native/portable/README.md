# Virtual NT9 R5 portable input preview
Created 2026-12-29 (UTC+8)
Updated 2026-12-29 09:01 (UTC+8) · Leo / NeoDWM profile
Updated 2026-12-29 09:42 (UTC+8) · Leo dictation, Magic and session recovery

The existing Mac entry remains unchanged. This opt-in preview keeps the R4 Node gateway, phone UI, device authentication, rate limits and stale-request checks. A Rust child receives bounded input commands over stdio. No shell commands or user-supplied paths are accepted from the phone. Successful dispatch means the OS accepted an input request. It does not prove which app handled it.

## Run from the repository root

Use Node 22+ and Rust stable. Linux needs X11 with XTEST and the X11 and Xtst development libraries for linking. On Windows use the MSVC toolchain. The prepared runtime copies already contain the release executable.

~~~sh
cargo build --release --locked --manifest-path native/portable/Cargo.toml
node bin/portable.mjs
~~~

The default is a dry run. For real input, start in an interactive Windows or X11 session with `node bin/portable.mjs --live`. macOS supports dry runs here and retains its original Swift helper for normal use. Wayland sessions are declined. Run only while supervising the foreground window. The preview lacks Mac secure-field checks, locked-session detection and foreground identity checks. Close sensitive applications before a live test.

The server binds to 127.0.0.1 only. For Android USB, use `adb reverse tcp:9909 tcp:9909` with a trusted device and open the printed localhost link on the phone. Compare the six digits and enter y only when they match. Enter p for another code, n to deny, r to revoke all devices, q to stop. Dry and live pairings are separate. Remove the test mapping with `adb reverse --remove tcp:9909` if created for this test.

## Scope

The portable client opens the keyboard. Tap the title to switch to the pad. Ctrl and Alt replace Mac modifier labels. Existing Command and Control bits both map to Ctrl. Punctuation assumes US layout. Pointer motion, buttons, dragging, scroll, navigation and common editing shortcuts are supported. Windows adds relative desktop switching. Agent, Magic, dictation, microphone, BLE, LAN and absolute workspace selection remain outside this preview. Some inherited setup and error messages still mention Mac.

## Verify

~~~sh
cargo test --locked --manifest-path native/portable/Cargo.toml
node --test test/portable/host.test.mjs
node --test test/portable/ui.test.mjs
sh test/portable/test-x11.sh
~~~

The browser test needs the existing Playwright dependency and Chromium/WebKit. Run the last command only on Linux with cc, Xvfb and xauth. It starts an isolated display. The observer checks key down/up, relative motion, click and drag release on disconnect. Never set NT9_TEST_XVFB manually on a working display.

## Remaining acceptance

Verify Android USB pairing, Windows input in an empty editor, actual desktop switching and Linux desktop behavior with the Owner. Retain the Mac release until R4 real-device acceptance and Rust gateway parity are complete.

## Leo / ANA NeoDWM

Use bin/leo for a dry run or bin/leo --live in the installed runtime. The launcher discovers one local NeoDWM session. The profile uses separate pairing storage. Pair through USB reverse as above. Single-tap a workspace number to switch, double-tap the Workspace key to return. The Agent panel owns one NeoST window per slot (Claude Code, Codex, Pi, DSH). An empty slot with an installed CLI starts a new interactive CLI in ~/work. Selecting it again focuses that window. Existing unrelated terminals stay outside this scope.

NeoDWM control IPC is read-only. The profile reads the configured bindings and uses the installed neodwm-focus-key and xprop tools. A confirmed Agent response verifies the window and desktop only. For an explicit foreground integration test run node test/portable/leo.mjs from the checkout in an idle NeoDWM session with the release helper built and /opt/ana/bin on PATH. It temporarily switches to a free workspace and runs a Codex version probe.

## Leo R5.2

Run NT9_PROJECT="$HOME/work/test" bin/leo --live to use the verified test project. Without a project, slots 5–8 resolve the newest readable saved session per CLI below ~/work at startup. They use isolated tmux socket nt9-leo. Codex uses the existing cx -s bridge. DSH uses dsh-tui. A focused window alone cannot guarantee the model is available. The session test opens real applications and leaves the four test sessions open for inspection.

Compile the fixed Right Alt helper on Leo with cc native/portable/typeless.c -I/usr/include/libevdev-1.0 -levdev -o bin/nt9-voice. The Leo-only udev rule grants lanny read access to the named virtual switch. Typeless must be running with RightAlt enabled. Each hold edge sends one short pulse. PipeWire confirms the Typeless capture stream. A transcript depends on Typeless. Do not mix physical and phone dictation during a hold. The foreground test requires a synthetic English WAV in .transfer/voice.wav and a free virtual audio source name nt9mic. It temporarily switches the default input.

Magic supports Firefox, Scratch, built-in phrases, explicit submit and custom text/shortcut tiles. Only text clipboard contents are restored. Avoid using Magic over rich clipboard data or sensitive windows. Some Mac-specific settings and actions remain unavailable.
