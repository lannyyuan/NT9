# Virtual NT9 R4
Created 2026-12-26 (UTC+8)
Updated 2026-12-27 12:18 UTC+8
Updated 2026-12-28 (UTC+8) · [R4 Mac Host and phone client](R4.md)

这是 2026-12-28 工程指南的历史副本。部分内容沿用早期实现。当前安装、连接和操作请看[简体中文手册](../README.zh-CN.md)。

把旧手机变成 Mac 的操作键盘。手机端是一份 HTML，Mac 端是一个本地服务。

需要 macOS、Node 22 以上和 Xcode 命令行工具。无需安装依赖，无需联网。

## 启动与停止

```sh
cd ~/work/NT9
node bin/nt9.mjs doctor           # 检查权限、桌面、应用
node bin/nt9.mjs start --dry-run  # 演练：连接和按键都真实，Mac 不执行动作
node bin/nt9.mjs start            # 正式使用
```

首次启动会编译辅助进程，约半分钟。终端随后显示地址、二维码和配对码。

在服务终端里输入：`p` 新配对码，`y` / `n` 回应配对，`s` 状态，`r` 撤销全部，`q` 停止。另开终端可用 `node bin/nt9.mjs stop`。

## 手机接入

默认只监听本机。手机有两种接入方式，任选一种。

### Android，USB 转发（最简单）

需要 Android platform-tools 里的 `adb`，本机目前没有安装。手机打开 USB 调试并连上 Mac：

```sh
adb reverse tcp:9909 tcp:9909
```

手机 Chrome 打开终端里的 `http://localhost:9909/#p=…`。服务仍然只监听本机，不需要证书。

### 局域网，HTTPS（iPhone 必须用这种）

```sh
ipconfig getifaddr en0                    # 查本机私网 IP
node bin/nt9.mjs cert 192.168.x.x         # 只生成文件，不安装
node bin/nt9.mjs start --lan 192.168.x.x  # 只监听这个地址
```

把 `.nt9/tls/nt9-ca.crt` 传到手机并手动信任：

- **Android**：设置里搜索“CA 证书”，选择安装，选中文件。
- **iPhone**：用隔空投送接收，在“设置 > 通用 > VPN 与设备管理”安装，再到“设置 > 通用 > 关于本机 > 证书信任设置”打开开关。

生成后签名私钥即被丢弃，这张 CA 无法再签发其他证书。IP 变化后需重新生成并重新信任。没有证书时，局域网模式拒绝启动。

### 配对

扫码或手动输入配对码。手机和终端会显示同一个 6 位数字，核对后在终端输入 `y`。配对码 120 秒内有效，只能用一次。之后打开同一地址会自动连接。

手机地址变化（例如 IP 改变，或把页面添加到 iPhone 主屏幕）时需要重新配对。

## 权限

系统设置 > 隐私与安全性 > 辅助功能，允许你用来启动 NT9 的终端应用，然后重启 NT9。没有这项权限时，切换应用仍然可用，其他动作会拒绝并说明原因。

## 配置

```sh
node bin/nt9.mjs config   # 生成并显示配置文件路径，保存后自动生效
```

配置有误时继续使用旧配置，并在终端说明问题。

**Agent 九格**：顶行是 Claude Code、Codex、Pi，显示点一下会去哪个项目。

- 点顶行：立即回到该助手最近用过、且不是当前的位置。1.6 秒内继续点同一格，会按本轮开始时的顺序逐个往回走，走完再循环。
- 点下两行的项目名：直接到那个位置。
- 按住顶行半秒后松开，或点右上“全部位置”：查看该助手的所有位置，并恢复已退出的会话或新开。新开和恢复只在这里出现。
- 手动切换窗口、按其他键或停顿超过 1.6 秒，都会结束本轮。

不是 NT9 启动的助手也会记录，前提是能确认焦点就在它的终端里：

| 终端情况 | 能否识别 |
|---|---|
| NT9 新开的会话 | 能，窗口标题唯一 |
| tmux，开启 `set-titles` 且使用默认标题格式 | 能 |
| tmux，开启 `focus-events` | 能，但要先离开该窗口一次 |
| “终端”应用，标题含目录与程序名，且同目录只有一个该助手 | 能 |
| 标题里显示 tty 的终端 | 能 |
| 其他情况，包括后台标签页 | 不确定时不记录，手机显示“当前位置未确认” |

想让 tmux 会话都能识别，在 `~/.tmux.conf` 自行加入 `set -g set-titles on` 和 `set -g focus-events on`。NT9 不会改这个文件。

历史保存在 `.nt9/recall.json`，只含项目名、会话编号、窗口号、桌面 ID、tty 和 tmux 位置，不含对话、标题或完整路径。删除该文件即可清空。

新开目录取 `agents` 里 `"do": "launch"` 那一项的 `cwd`。要改回 R3 的固定九格，设 `"agentView": "slots"`，格式如下：

```json
{ "slot": 1, "name": "Claude Code", "icon": "claude", "kind": "cli", "cli": "claude", "do": "activate" }
{ "slot": 4, "name": "Claude Code", "icon": "claude", "kind": "cli", "cli": "claude", "do": "launch", "cwd": "~/work/NT9" }
{ "slot": 7, "name": "Claude Code", "icon": "claude", "kind": "cli", "cli": "claude", "do": "resume", "session": "完整的会话 UUID" }
```

- `cli` 只能是 `claude`、`codex`、`pi`，启动参数固定，不能自定义。
- 会话编号用 `node bin/nt9.mjs sessions` 查看，或在助手里用 `/status`（Claude Code、Codex）、`/session`（Pi）。空白会话要有内容后才会保存，之后才能恢复。
- 窗口用“终端”打开。改用 iTerm2：`"cliTerminal": "com.googlecode.iterm2"`（未实测，首次可能弹出确认）。
- 助手运行在独立的 tmux socket `nt9-agents` 里。停止 NT9 或关掉窗口后助手继续运行，在助手里输入退出命令才会结束。
- 首次在某个目录启动时，助手可能询问是否信任该目录，请在 Mac 上自己决定。

固定九格模式下，也可以把任意一格改成桌面应用、指定窗口或现有的 tmux pane：

```json
{ "slot": 1, "name": "Claude 桌面版", "icon": "claude", "kind": "app", "bundleId": "com.anthropic.claudefordesktop" }
{ "slot": 2, "name": "ChatGPT", "icon": "agent", "kind": "app", "bundleId": "com.openai.codex" }
{ "slot": 3, "name": "NT9", "icon": "code", "kind": "window", "bundleId": "com.googlecode.iterm2", "window": "窗口标题的一部分" }
{ "slot": 4, "name": "CC", "icon": "claude", "kind": "tmux", "target": "work:1.0", "command": ["claude"], "terminal": "com.googlecode.iterm2" }
```

`com.openai.codex` 是 ChatGPT 桌面应用，不是 Codex CLI。桌面应用没有运行时只提示，要允许启动就加 `"launch": true`。tmux 的 `target` 与 `command` 用这条命令查看：

```sh
tmux list-panes -a -F '#{session_name}:#{window_index}.#{pane_index} #{pane_current_command}'
```

图标可用：`claude code pi agent globe folder term doc`。

**短语**：改 `phrases` 里的 `text`。`autoSubmit` 设为 `false` 时只填入，不提交。默认没有授权任何目标，点短语只显示预览。授权方式：

- 桌面应用：`"phraseApps": [{ "bundleId": "com.anthropic.claudefordesktop", "submit": "return" }]`
- tmux 里的 Claude Code：给该槽位加 `"phrase": "claude-code"`

只有输入框确认为空、焦点匹配时才会填入，填入内容核对一致后才提交。有草稿、密码框、审批提示、普通终端都会拒绝。授权前先用一个无关紧要的对话试一次。

**听写**：`mode` 按听写软件的热键类型选择。

| mode | 热键类型 | 行为 |
|---|---|---|
| `dual` | 豆包输入法，`hotkey` 为 `rightalt+space`，`holdHotkey` 为 `rightcmd` | 短按松手切换，按满 500ms 触发按住说话，松开、取消或断线时释放右 Command。是否录音以豆包为准 |
| `toggle` | 同一个热键开关 | 每按一次发一次。按住说话不可用 |
| `startstop` | 开始、停止两个不同热键 | 短按保持，按住说话均可用 |
| `hold` | 按住才听写 | 仅按住说话，松手即停 |

```json
"dictate": { "mode": "toggle", "hotkey": "alt+space", "stopHotkey": null }
```

热键写法：`cmd ctrl alt shift fn` 加一个键，或单独的 `fn`、`rightcmd`、`rightalt`、`f13`。

**桌面**：`doctor` 会列出可直达的桌面，桌面不足的编号显示为灰色。双击往返按桌面本身记录，重排或删除桌面后仍然有效。其余桌面在“系统设置 > 键盘 > 键盘快捷键 > 调度中心”启用“切换到桌面 N”。NT9 不修改系统快捷键。

### 语言

界面有 11 种语言，默认英文，选择保存在手机上：初次设置页，或“高级设置 › 通用”。六个常用语实际输入的语言另选，默认英文，保存在 Mac 上：“高级设置 › 按键 › 六个常用语”。切换界面语言不影响输入内容。

## 撤销、更换与回滚

```sh
node bin/nt9.mjs status            # 查看已配对设备的 id
node bin/nt9.mjs revoke <id|all>   # 立即断开并失效
node bin/nt9.mjs report            # 每日次数、错误、延迟
```

更换手机：撤销旧设备，再按 `p` 配对新手机。同一时间只有一台设备能控制。

完全移除：停止服务，删除工程里的 `.nt9/` 目录，在手机上删除 NT9 证书，在辅助功能里取消终端授权。没有登录项或后台服务需要清理。

先结束 NT9 启动的助手：`tmux -L nt9-agents kill-server`（会关闭其中所有会话窗口）。

代码回滚到实施前：`git switch main`；回到 R2：`git switch --detach 0963c9b`。各阶段提交见 `git log --oneline`，可用 `git revert <提交>` 单独撤销。

## 安全与隐私

- 手机只发送动作名和槽号，不能发送文字、路径或命令。
- 手机私钥由浏览器生成且不可导出，Mac 只保存公钥。登录采用一次性签名，长期凭证不经过网络。
- 剪贴板、输入框内容和窗口标题不会发到手机，也不写入日志。
- 试用记录只含动作、槽号、结果和耗时，位于 `.nt9/metrics.jsonl`。

## 测试

```sh
npm test               # 单元
npm run test:server    # 配对、去重、断线，仅回环
npm install && npm run test:ui     # Chromium 与 WebKit，需要 Playwright 浏览器
npm run test:host      # 弹出受控测试窗口约十秒，并短暂切到访达
npm run test:live      # 真实切换桌面，真实启动三个助手。只在空闲 5 分钟后运行，检测到操作即停
```
