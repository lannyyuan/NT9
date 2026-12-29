# Virtual NT9 R6.4
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)

Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · 输入 / 自定义 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 (UTC+8) · R6.4 · Mac M4 / Leo / Mi 8
Updated 2026-12-29 (UTC+8) · v6.4.0 · Release & USB setup

[English](README.md) · [简体中文](README.zh-CN.md) · [**v6.4.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.4.0/Virtual-NT9-6.4.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest)

把闲置手机变成 Mac 或 Leo（Linux）的五键遥控器。打开 `/r6/` 进入新版 Agent 航显牌。左侧直达已打开的桌面应用，横滑每行可浏览更多终端，点「恢复」可重新进入已保存的会话。旧布局保留在 `/r6`。

[**小米 8 实测 · 航显牌与会话恢复**](docs/R6.4.md)

![NT9 C1.1 · Mi 8](docs/screenshots/r64-agent.png)

## Mac + Android USB

安装 Node.js 24 或更新版本、Xcode 命令行工具和 Android Platform-Tools。下载上方 ZIP 并解压，在项目根目录启动演练模式。首次启动会编译本地助手。

```sh
node bin/nt9.mjs doctor
node bin/nt9.mjs start --usb --dry-run
```

启用手机 USB 调试，连接数据线并核对电脑授权。另开一个终端执行以下命令。

```sh
adb reverse tcp:9909 tcp:9909
```

手机 Chrome 打开 `http://localhost:9909/r6/`。在第一个终端按 `p` 生成配对码，手机输入后核对两端数字，一致才按 `y`。演练模式不发送真实输入。按 `q` 退出后，运行 `node bin/nt9.mjs start --usb` 启用控制。已配置其他端口时请替换 9909。

## 功能与兼容性

- Agent 支持 Claude Code、Codex、Pi 和 DSH。请先安装所需 CLI 和 tmux。恢复依赖当前 Host 的本地存档。
- Workspace 可编辑工作区名称。Magic Key 支持自定义快捷操作。Input 提供触控板，Dictate 使用主机配置的听写快捷键。
- [Mac 设置与听写](docs/HOWTO-Mac.md) · [局域网发现](docs/R6-LAN.md) · [Leo / NeoDWM 适配](native/portable/README.md)
- 已验证 Mac M4 与小米 8 的四种会话恢复，以及 Leo 的连接和列表。Linux 适配需要单独配置，未在通用 Linux 桌面验证。

[R4 · Archive](https://github.com/lannyyuan/NT9/blob/82048dbf5c16b5f84c0f1d6109d863d1f7c647e0/README.zh-CN.md)
