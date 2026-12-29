# Virtual NT9 · STATUS
Created 2026-12-26 (UTC+8)
Updated 2026-12-28 10:00 UTC+8
Updated 2026-12-28 (UTC+8) · [R4 Mac Host and phone client](docs/R4.md)
Updated 2026-12-28 (UTC+8) · [输入、魔法键与听写](docs/R4.md)
Updated 2026-12-29 (UTC+8) · R5 portable input preview. Reuse R4 pairing and test Rust adapters on Windows and Linux X11.
Updated 2026-12-29 09:01 (UTC+8) · Leo / NeoDWM profile
Updated 2026-12-29 09:42 (UTC+8) · Leo dictation, Magic and session recovery

## R4 · 输入与自定义（当前）

第四键改为输入。单击触控板，双击虚拟键盘。魔法键第二页有九个自定义位置，听写页整合红圈触控板与四角操作。旧版快删说明仅供历史追溯。

- 功能提交 6b9ec13、122c9bc、0204f82、ad2cc6e。最后一项修复辅助程序启动与虚拟键盘映射。
- 隔离测试两组分别通过 71 和 22 项。离线第四键标签修复后单项复测通过。小米 8 经 USB 确认页面加载及九格可见，真实前台输入、拖选及语音效果待验收。
- 以当前页面重新生成六张英文截图和滑动画廊，使用模拟 Host。

## R4 · 多语言（历史检查点）

- 分支 `fix/nt9-r4-phone`，基于 `124f522`，已部署 edd1336，手机页面已更新。报告：`reports/R4-I18N.md`

| 项目 | 状态 |
|---|---|
| 11 种界面语言，默认英文，手机侧保存 | 完成，双浏览器测试 |
| 六个常用语语言单独可选，Mac 侧保存 | 完成，隔离测试 |
| Mac 编辑对话框语言 | 文字已测，真实窗口未测 |
| 9 种新语言的母语校对 | 待办 |
| 真机验收 | 小米 8 已加载 11 套语言，完整验收待 Owner |

## R4 · Agent Recall 方案 A

- 分支 `feat/nt9-r4-recall`，基于 `9f9b2ec`，保留蓝牙修复。只做本地隔离测试，不重启现有服务，不动真实桌面、手机与 `nt9-agents`。

| 项目 | 状态 |
|---|---|
| M1 三个 CLI 的持久最近使用历史 | 完成，隔离测试 |
| M2 连续回溯与最后意图 | 完成，隔离测试 |
| M3 手机九格、全部位置、恢复与新开 | 完成，双浏览器测试 |
| M4 隔离测试与双浏览器回归 | 完成，111 项通过 |
| M5 报告 `reports/R4-RECALL.md` | 完成 |
| 真实桌面与真机验收 | 小米 8 已加载 11 套语言，完整验收待 Owner |

## R3 · macOS

- 分支 `feat/nt9-r3-mac`，基于 R2 `0963c9b`，未推送。报告：`reports/R3-MAC.md`

| 项目 | 状态 |
|---|---|
| M2 桌面切换 | 完成，桌面 1 与 2 之间已实测；3–6 直达未逐个切换 |
| M3 Claude Code、Codex CLI、Pi CLI 的新开、切换、恢复 | 完成，三个真实 CLI 已实测 |
| 真机与三条链路上的 R3 复验 | 未测，需重启服务加载 R3 |
| Windows、AHK、Linux | 延后 |

R2 见 `reports/R2-CONNECTIONS.md`。以下为 R1 记录。

## R1

- 接单：2026-12-26（UTC+8），实施 Claude Code
- 规格：`Virtual-NT9-PRD-v1.0.md`（最高优先）、`docs/original/` 五份 Markdown、Mockup、`docs/Current-Wireframes.html`
- 当前：M1–M5 完成，等待 Owner 实机验收（M6）
- 分支：`feat/virtual-nt9-r1`，未推送，未合并到 `main`

| 阶段 | 状态 | 证据 |
|---|---|---|
| M1 源资料、宿主能力、复用判断 | 完成 | `reports/M1-host-and-reuse.md` |
| M2 纯 HTML 五键与三主题 | 完成，无头浏览器验证 | `client/index.html`、`test/artifacts/` |
| M3 本地服务与配对 | 完成，回环验证 | `server/`、`test/server/` |
| M4 真实宿主适配 | 完成，受控窗口实测 | `native/`、`test/host/` |
| M5 联调、指南、报告 | 完成 | [历史工程指南](docs/engineering-guide-2026-12-28.zh-CN.md)、`reports/ACCEPTANCE.md` |
| M6 实机与七天试用 | 归 Owner | 步骤见验收报告 |

## 需要 Owner

1. 听写热键：豆包读不到设置，TypeLess 未发现安装。未配置前 Dictate 不发送任何按键。
2. 手机接入方式：安装 `adb` 走 USB，或信任证书走局域网 HTTPS。
3. 短语授权目标。默认无，只显示预览。
4. 未测项：切换桌面、锁屏、真实指针与剪贴板、真实助手、真机浏览器、局域网延迟。

## 记录

- 图册原件由 Maple 校验，本工程未打开。其余 6 份原件校验一致。
- 开发沙箱禁止本地端口、tmux 与窗口系统，相关测试在沙箱外运行，只监听 127.0.0.1。
- 测试期间未锁屏、未切换桌面、未向真实对话发送内容、未访问现有 tmux 会话。受控测试短暂弹出测试窗口并切到访达。
- 未改系统设置、未装全局依赖、未授权限、未推远端。

## 2026-12-27 · USB 拔线切换
已接单。核对本机授权、实现 USB 失联切换到已授权 BLE、隔离测试取消及防重放，不打断现有测试。

- USB 失联复用同源已认证设备，手动取消回 USB。Chromium/WebKit 隔离验证 11 个用例 + 2 组通过，旧页原地升级 6 个用例 + 2 组通过。小米 8 当前页已热更新并保持 USB 在线，未重启 Host，未做真拔线。当前 Chrome 无 getDevices，页面重开可能需手点选择。

## 2026-12-27 · 四键触控板
保留 Backspace 的短删和长按进出，快速删除改为 10 秒，计时线 2px、19% 不透明度。验证单指按住拖选、双击拖选、双指轻点与惯性滚动，五键固定在右。

- 左屏顶部撤销、右键、粘贴、复制。轻点、双击、350ms 长按或第二击按住拖选，双指轻点右键和惯性滚动。触控板内短删后仅临时替换工具条。
- 核心单测 18/18。隔离 UI 全量首轮 63/65 个用例，另两例预期 CSS 字符串 10s，浏览器回传 10000ms。校正断言后两引擎专项 16/16，旧页面原地更新专项 16/16。测试输出在 .nt9/pad4/。Host 与原生助手操作为模拟。
- 小米 8 当前页面热更新，USB 在线，原 BLE 设备对象保留。未重启现有 Host，重新加载前需更新运行中的 Host。未在真实前台编辑或代替 Owner 验收。

## 2026-12-27 · 豆包听写
已从豆包输入法设置核对免按右 Option + Space，按住右 Command。仅配置 NT9，验证短按/长按互斥、断线释放与右侧修饰键事件，不触发真实录音。

- 已部署到 Mac 当前 NT9 实例及小米 8 原页面，保持 USB 在线，蓝牙仍广播。仅本机 .nt9/config.json 启用 dual，通用安装默认关闭。
- 19 个核心用例和 4 个双浏览器听写用例通过。Swift 隔离拦截验证右 Option 61、Space 49 按下和松开、右 Option 释放，以及右 Command 54 按下释放。未启动真实语音或向前台输入，豆包实听待 Owner 验收。

## 2026-12-27 · 手机麦克风
复用经认证的 USB、Wi-Fi、BLE 连接传送 Opus。先以合成信号验证，保留 Mac 麦克风。
- USB、WSS、加密 GATT 已用小米 8 发送合成音并在 Mac 解码。试音及设备要求见 reports/PHONE-MIC.md。真实麦克风和豆包识别待验，默认保留原有 Mac 采音。

## R5 · Portable input preview
Created 2026-12-29 (UTC+8)

- Base 82048db. [Build, run and limits](native/portable/README.md). Mac production entry unchanged. Node gateway and Rust input helper coexist.
- Mac M4 passed 81 existing unit/server tests, 23 locale/keycap checks, 2 portable browser checks, 3 Rust tests and the portable protocol dry run. MI 8 fetched the identical 208177-byte HTML through temporary USB reverse port 19879. Removed that mapping and preserved 9909.
- Asus-WIN passed 4 native Rust tests, paired protocol dry run and launch/exit in both modes. No foreground injection or desktop switch tested.
- Leo passed 4 native Rust tests and 2 protocol tests. Xvfb independently observed 7 events including drag release on disconnect. Live startup without DISPLAY refused.
- Pending Owner acceptance on physical desktops and phone. No release, login item or background listener added.

## Leo · R5 NeoDWM
Created 2026-12-29 09:01 (UTC+8)

Installed bin/leo on Leo. Paired test client verified workspace 1 → 9, Codex version probe in NeoST, back to 1, recall of same window on 9 and restoration of original view and focus. Four CLI version probes passed. Chromium and WebKit verified Agent and workspace requests with simulated Leo capabilities. Physical phone and interactive Agent sessions pending.

## Leo R5.2
Created 2026-12-29 09:42 (UTC+8)

Restored Claude, Codex via cx -s, Pi and DSH TUI histories under ~/work/test, checked terminal content and closed test panes. No paid inference or current provider readiness tested. Verified Magic insert, explicit submit and a custom key. Two synthetic dictations reached GTK Scratch on the physical desktop. Final run recorded 7.712 s and 29 characters. Restored input, workspace and focus. MI 8 acceptance deferred by Owner. Mac regression 84 passed, 1 Linux-only skipped.
