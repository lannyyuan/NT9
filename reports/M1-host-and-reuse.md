# M1 源资料、宿主能力与复用判断

日期：2026-12-26 · 宿主：macOS 27.2.1，arm64，Node 25.9.0，Swift 6.4.2

## 源资料

`docs/original/` 中除图册外的 6 份原件与 `SHA256SUMS` 一致。图册由 Maple 校验，本工程未打开。

冲突按 PRD 第 6 节处理，落地结果：

| 冲突点 | 采用 |
|---|---|
| 旧键序 Agent / Command / Back / Accept / Dictate | Agent / Magic Key / Workspace / Backspace / Dictate |
| Magic Key 混排、Common 命名、确认页 | 4+4+1，点选即触发 |
| 快删面板 2.8s、5s | 2s，使用时刷新 |
| Mockup 中按下超过 500ms 也直接显示录音 | 只显示“已发出”，录音状态以 Mac 为准 |
| Mockup 的虚构电量、桌面画面、自动演示 | 全部移除 |

## 宿主能力（只读探测）

“可用”表示系统接口与权限在本机探测到，不等于动作已经实机验收。动作验收见 `ACCEPTANCE.md`。

| 能力 | 探测结果 | 归类 | 降级 |
|---|---|---|---|
| 辅助功能、事件发送 | 从当前终端启动时均已授权 | 可用 | 未授权时应用切换仍可用，其余拒绝并给出原因 |
| 桌面枚举 | 6 个桌面，可识别当前桌面。使用 SkyLight 私有只读接口 | 可用 | 读不到时不标当前桌面 |
| 桌面直达热键 | 系统快捷键 1–6 已启用，7–9 未启用 | 可用 1–6 | 7–9 置灰；全部不可用时改为左右切换 |
| 锁屏 | 系统 Ctrl+Cmd+Q | 待实机 | 无 |
| 浏览器、Finder、终端、编辑器 | Safari 为默认浏览器，iTerm2、Terminal、Cursor、VS Code 已安装 | 可用 | 配置按候选顺序取第一个已安装的 |
| Agent 应用 | Claude、Codex 桌面版已安装并运行 | 可用 | 未运行时拒绝，不自动新开 |
| Agent CLI | `claude`、`codex`、`pi` 与 tmux 3.6a 已安装 | 需 Owner 指定 pane | 未绑定置灰 |
| 豆包输入法 | 已安装，偏好设置中读不到快捷键 | 缺配置 | Dictate 置为未配置 |
| TypeLess | 未发现安装 | 待验证 | 同上 |
| adb | 未安装 | 待 Owner 决定 | 走可信证书局域网 |

## 复用判断

| 需要 | 选择 | 依据与许可 |
|---|---|---|
| HTTP、TLS、签名 | Node 内置模块 | 本机已有运行时 |
| WebSocket 服务端 | `ws` 8.23.4，随仓库携带于 `server/vendor/ws` | MIT，零依赖。Node 没有内置服务端，自写帧解析风险更高。随仓库携带使启动无需联网，也避开本机 npm 缓存的属主问题 |
| 系统动作 | 单文件 Swift 辅助进程 | AppKit、CGEvent、Accessibility 均为系统框架，空闲事件驱动 |
| 二维码 | CoreImage `CIQRCodeGenerator` | 系统自带，本地生成 |
| 图标、配色、手势定义 | 沿用本工程 Mockup 与当前线框 | 自有资产 |
| 浏览器测试 | `playwright-core` 1.64.0，仅开发依赖 | Apache-2.0，与本机已缓存的 Chromium、WebKit 对应 |

openDeck 与 WebDeck 按 PRD 的描述只借用两点：事件与状态分离、扫码入口。未引入其代码，也未重新审阅其源码。Electron、二维码库、前端框架均未采用。
