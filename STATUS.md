# Virtual NT9 · STATUS
Updated 2026-12-27 12:18 UTC+8

## R4 · Agent Recall 方案 A（当前）

- 分支 `feat/nt9-r4-recall`，基于 `9f9b2ec`，保留蓝牙修复。只做本地隔离测试，不重启现有服务，不动真实桌面、手机与 `nt9-agents`。

| 项目 | 状态 |
|---|---|
| M1 三个 CLI 的持久最近使用历史 | 完成，隔离测试 |
| M2 连续回溯与最后意图 | 完成，隔离测试 |
| M3 手机九格、全部位置、恢复与新开 | 完成，双浏览器测试 |
| M4 隔离测试与双浏览器回归 | 完成，111 项通过 |
| M5 报告 `reports/R4-RECALL.md` | 完成 |
| 真实桌面与真机验收 | 未测，归 Owner，需重启服务 |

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
| M5 联调、指南、报告 | 完成 | `README.md`、`reports/ACCEPTANCE.md` |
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
