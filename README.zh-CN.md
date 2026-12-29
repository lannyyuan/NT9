# Virtual NT9 R6.5

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · 输入 / 自定义 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 (UTC+8) · R6.4 · Mac M4 / Leo / Mi 8
Updated 2026-12-29 (UTC+8) · v6.4.0 · Release & USB setup
Updated 2026-12-29 (UTC+8) · 简化使用与验证说明
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

把闲置手机变成五键遥控器。横屏操作即可找回智能体会话、切换工作区、打开应用、移动指针和控制听写。

**测试通过** · ARM64 (macOS) · Intel x64 (Linux)

[快速开始](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ 小米 8 实机演示 · 切换终端**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [新版静态截图 · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="真实英文手机页的智能体面板，连接模拟 Mac，显示合成会话。"> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="工作区、可达桌面和返回格。"> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="魔法键的两个应用与六个常用语。"> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="全幅触控板与五个重新分配的侧键"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="听写触控板与四角操作"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="设置概览和试音入口。"></pre>

[↔ 左右滑动 · 下载交互图册](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · [截图](#screenshots)由 Playwright Chromium 在临时回环环境中以 844×390 CSS 像素捕获。USB-C 是页面对该连接的标记，模拟环境未启用 Wi-Fi。拍摄未使用实机、系统输入或真实麦克风。

<a id="r65"></a>

**R6.5 · 新版静态截图** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="智能体" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="工作区" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="魔法键" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="触控板" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="键盘" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="听写" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="连接" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="外观" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## 安装 Mac Host

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

下载 ZIP 并在终端打开解压目录，或用下方命令克隆仓库。首次启动会编译本地助手。

如未安装命令行工具，先运行 `xcode-select --install`。

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

在 macOS **系统设置 → 隐私与安全性 → 辅助功能**中允许启动 NT9 的终端，修改后重启 Host。用 `doctor` 检查权限和可用桌面。先加 `--dry-run` 演练，Mac 不执行按键动作。保持 Host 终端开启。

## 连接手机

### Android USB-C

在 Mac 安装 Android Platform-Tools。手机开启 USB 调试，用数据线连接并在手机上授权这台 Mac。在一个终端启动 NT9，再在另一个终端运行 `adb reverse`。在 Android Chrome 打开 `http://localhost:9909/r6/`。重新插线后如有需要，重新执行转发。

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi HTTPS

使用同一可信局域网。iPhone 用 Safari，Android 可用 Chrome。将示例 IP 换为 Mac 的私网 IPv4 地址。Wi-Fi 使用 `en0` 时可用 `ipconfig getifaddr en0` 查询。只把 `.nt9/tls/nt9-ca.crt` 传给手机。Android 将其安装为 CA 证书。iPhone 在**设置 → 通用 → VPN 与设备管理**安装描述文件，再到**通用 → 关于本机 → 证书信任设置**开启完全信任。打开 NT9 打印的 HTTPS 地址。IP 变更后重新生成证书并在新地址配对。

命令用 macOS 的 OpenSSL 生成证书，并用 `--usb` 保留 USB 入口。

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### 低功耗蓝牙

在 Host 启动命令后加 `--ble`，若 Mac 弹出权限提示则允许蓝牙。先通过 USB 或 HTTPS 加载实际页面并完成配对。在支持 Web Bluetooth 的浏览器（如 Android Chrome）内打开**设置 → 连接 → 蓝牙**，选择 NT9 并确认可能出现的系统提示。找不到设备时用 `status` 查看 `bluetooth`。BLE 承载控制和可选音频。网页由 USB 或 HTTPS 加载，已缓存的 USB 页面可离线打开。USB 断开后可在条件允许时切到已授权的蓝牙设备。iPhone Safari 使用 HTTPS。[连接细节][connections]

切换主机时，在「连接」中先选主机，再选 USB-C、BLE 或 Wi-Fi。优先使用目标主机的 USB，未接线时优先 BLE，Wi-Fi 由你手动选择。每台主机分别配对。无需把 USB 线换到另一台主机。

## 配对并开始

1. 打开所用连接的二维码链接，或在手机输入 8 位字符的配对码。在 Host 终端输入 `p` 可生成新码。配对码只能用一次，120 秒过期。
2. 比较手机与 Mac 的六位核对数字。一致时在 Host 终端输入 `y`，否则输入 `n`。配对后可选连接、麦克风、主题和界面语言，再点**开始使用**。初次建议保留 **Mac 麦克风**。
3. 用同一浏览器地址重连。USB 和 HTTPS 的来源不同，可能各有一条登记。同一时间只允许一个手机页面控制。停止演练后，用选定的命令去掉 `--dry-run` 重启，先在临时文档中试键。

终端输入 `s` 查看状态，`q` 停止。更换手机时先列出设备，把下面的 `DEVICE_ID` 换成要撤销的每条旧登记的 ID。Host 终端中 `r` 撤销全部。卸载时停止 NT9，按需移除本地状态目录和手机 CA，若辅助功能权限仅供 NT9 使用也可撤销。

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## 使用五个按键

| 按键 | 手势和效果 |
| --- | --- |
| **智能体** | 横滑每行浏览终端。点 Desktop 直达已打开的应用，点 Next 轮换终端，滑到行尾点 Restore 恢复已保存的会话。 |
| **工作区** | 点击后选可直达的桌面。在 250 ms 内双击工作区键返回。没有桌面 9 时，第 9 格是**返回**。没有直达快捷键时，可用已启用的左右切换。在**键盘 → 键盘快捷键 → 调度中心**启用直达。 |
| **魔法键** | 点击显示**浏览器**、**编辑器**和六个常用语。确认激活应用后显示触控板与六个控件。浏览器短按为后退、前进、刷新、定位地址栏、新建及关闭标签页。相应长按可切换标签、强制刷新、复制网址、新建窗口或重开标签。编辑器控件可撤销、全选、复制、粘贴、换行和保存。 |
| **输入** | 单击进入触控板，300 ms 内双击打开虚拟键盘。点标题 ⇄ 互换。在触控板上短按返回键退出，长按 600 ms 向 Mac 发送 Esc。 |
| **听写** | 豆包 `dual` 模式下，短按切换，按住 500 ms 开始按住说话，松开结束。默认未配置热键。按 Mac 上的听写软件设置。 撤销 · ⌥⌫ · 退格 · 换行 |

**触控板** ↓ 返回 → 中键 → 右键 → 左键 → 听写

按住左键，另一指滑动拖选。保持按住左键，可反复抬指换位。双指滑动滚屏，单指停留 450 ms 也可开始拖选。

**魔法键 2/2** · 左滑或点标题进入第二页。九格默认留空，可分别绑定应用、快捷键或短语。配置入口为 **设置 → 快捷键 → 自定义 · 3×3**。空格轻点无动作。绑定短语时，依次在 Mac 填入正文与按键名，手机只显示按键名。

**智能体设置。** 默认固定 Claude Code、Codex 和 Pi，第四列可切换。需要启动或恢复会话时，安装对应 CLI 与 tmux。用 `node bin/nt9.mjs config` 编辑 Host 配置。NT9 只记录能确认焦点的终端位置，部分窗口或后台标签可能无法直达。[回溯细节][recall]

## 分别设置两种语言

- **界面**跟随该手机浏览器保存的 NT9 选择。可在配对、初始设置或**设置 → 高级设置 → 通用**中选择，每页三种。默认英文。
- **常用语**由 Host 单独保存，在**设置 → 高级设置 → 按键 → 六个常用语**选择，默认也是英文。顺序为修测、进度、收到、同意、复查、继续。短按短语只输入文字，长按 500 ms 输入并回车。如果无法确认上一次的草稿，会重新输入整句再回车。左上角语言代码表示输入语言和界面语言不同。在设置的短语面板点某句，可在 Mac 上编辑，留空保存恢复默认。[语言细节][i18n]

两处分别提供同样的 11 种语言。

## 设置听写和音频

用 Mac 麦克风时，在 Host 配置中编辑 `dictate`。豆包的 `dual` 用 `rightalt+space` 和 `rightcmd`。其它 Mac 模式有 `toggle`（一个热键）、`startstop`（两个热键）和 `hold`（仅按住说话）。回执仅表示已发出快捷键，录音状态在 Mac 听写软件里查看。

使用可选的**手机麦克风**需浏览器支持采音和 WebCodecs Opus。实时听写的 Mac 需要 libopus、BlackHole 2ch 和豆包 `dual` 模式。只在豆包中把输入选为 BlackHole 2ch，保留系统默认输入和输出。到**设置 → 试音**允许浏览器麦克风权限，运行 5 秒电平测试后，在声音设置中选**手机**。点听写键开关，或按住后松手结束。保持网页在前台。单次约限 149 秒。切回时选 **Mac**，豆包恢复自动检测。[音频接入与证据][mic]

<a id="screenshots"></a>

## 截图

1. [真实英文手机页的智能体面板，连接模拟 Mac，显示合成会话。](docs/screenshots/03-agent.png)
2. [工作区、可达桌面和返回格。](docs/screenshots/05-workspace.png)
3. [魔法键的两个应用与六个常用语。](docs/screenshots/06-magic.png)
4. [全幅触控板与五个重新分配的侧键](docs/screenshots/07-input.png)
5. [听写触控板与四角操作](docs/screenshots/09-dictate.png)
6. [设置概览和试音入口。](docs/screenshots/10-settings.png)

## 测试与限制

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

[截图脚本](docs/capture-screenshots.mjs)使用仓库内的手机页面与测试替身，[文档检查](docs/verify-readmes.mjs)离线运行。前面的快速开始命令供真实 Mac 安装使用。`npm run test:host` 和 `npm run test:live` 可能影响前台桌面，仅在明确要做 Mac 实测时运行。[历史中文工程指南][history]

## 致谢与许可证

感谢 [ws][ws] 维护者提供仓库内置的 WebSocket 服务端（[MIT 许可证][ws-license]），以及 [Playwright][playwright] 提供浏览器测试工具（Apache-2.0，仅开发）。NT9 使用 Node.js 和 macOS 系统框架。Android Platform-Tools、tmux、智能体 CLI、豆包、libopus 和 BlackHole 是独立的可选工具或集成。[复用说明][reuse]

NT9 仓库没有项目级许可证文件。随仓库分发的代码保留上游声明。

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
