# Virtual NT9 R4 · Mac Host 安装与听写设置
Created 2026-12-29 (UTC+8)

推荐先用 Android USB 和 Mac 麦克风。手机控制听写开关，声音由 Mac 或接在 Mac 上的耳机采集。确认能在空白文档里输入后，再试手机采音。

## 1. 准备 Mac

适用于 Apple Silicon Mac。安装 Node.js 22 或更高版本、Xcode Command Line Tools。Android USB 另需 Android Platform-Tools。解压 Release 的 Virtual-NT9-R4-Mac.zip，在包含 bin、server、client、native 的目录打开终端。它是源码运行包，首次启动在本机编译辅助程序。基本控制无需 npm install。

```sh
node --version
xcode-select -p
node bin/nt9.mjs config
node bin/nt9.mjs doctor
```

若找不到开发工具，运行 `xcode-select --install`，安装后重试。用 Homebrew 的用户可用 `brew install node` 和 `brew install --cask android-platform-tools` 补齐缺失项。

在 macOS「系统设置 → 隐私与安全性 → 辅助功能」允许用于启动 NT9 的终端，重新打开终端并回到项目目录。重新运行 doctor，核对辅助功能和发送按键。桌面直达另需在「键盘 → 键盘快捷键 → 调度中心」启用切换到桌面 1、2 等快捷键。先在 Mac 键盘上逐一试通。

## 2. 首次配对与真实执行

手机启用 USB 调试，插上数据线并核对授权设备。终端 A 运行以下命令并保持打开。

```sh
node bin/nt9.mjs start --usb --dry-run
```

终端 B 运行以下命令。若连接多台设备，在 reverse 前加 `-s 设备序列号`。

```sh
adb devices
adb reverse tcp:9909 tcp:9909
```

在 Android Chrome 打开 `http://localhost:9909/`。此地址仅走 USB 转发。演练模式不会向前台输入。Host 终端按 p 生成 120 秒有效的八位配对码，填入手机。两端六位核对数字相同才按 y，否则按 n。初始设置选 Mac 麦克风。以后使用同一浏览器和地址。

终端 A 按 q 停止演练，再启动真实模式。终端 B 运行 `node bin/nt9.mjs status`，确认 dryRun 为 false、active 显示手机。先在空白文档试按，避开终端和聊天发送框。

```sh
node bin/nt9.mjs start --usb
```

## 3. 豆包语音输入与热键

先在 Mac 启用豆包输入法，切到豆包，在豆包自己的快捷键设置中完成下表。不同版本菜单名称可能不同。先用实体键盘验证三项，再配置 NT9。

| 动作 | Mac 端绑定 | 手机上怎么用 |
| --- | --- | --- |
| 连续听写 | 右 Option + 空格 | 短按 Dictate 开始，再短按停止 |
| 按住说话 | 右 Command | 按住 Dictate 达到 500 ms，松开结束 |
| 智能整理 | 右 Option + 退格 | 听写结束后点整理角键。豆包须正在运行且是当前输入法 |
| 换行 | Shift + Return | 点换行角键，具体行为取决于前台应用 |

**默认听写关闭。** `node bin/nt9.mjs config` 输出实际配置文件路径，默认是项目的 .nt9/config.json。若设置了 NT9_HOME，以输出路径为准。不要编辑 config/default.json。只替换顶层 dictate 的值，保留其他字段。也可在项目根目录复制以下命令，自动备份现有文件、写入并验证。先结束录音。

```sh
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

期望看到 `Dictate：dual rightalt+space rightcmd`。Host 监听保存并提示配置已更新。格式有误时保留旧配置。dual 固定使用这两个热键，右 Control 不能替代右 Command。智能整理由原生助手单独处理，先用临时文字验证豆包已绑定，否则 Option + 退格可能删词。结束听写再整理。

**其他语音应用**可将上面的 cfg.dictate 赋值改成以下任意一行。F5、F6 仅为示例，先确保应用接收对应功能键并无系统冲突。

```js
cfg.dictate={mode:'toggle',hotkey:'f5'}
cfg.dictate={mode:'startstop',hotkey:'f5',stopHotkey:'f6'}
cfg.dictate={mode:'hold',hotkey:'rightcmd'}
cfg.dictate={mode:null,hotkey:null,stopHotkey:null}
```

四行依次为单键切换、独立开始和停止、仅按住、停用。选择一种即可。普通组合键按修饰键加主键填写，例如 ctrl+shift+space。doctor 检查写法，实际识别需看 Mac 应用。手机绿色连接点表示连接状态，麦克风图标单独显示听写状态。最终文字在 Mac 上查看。

## 4. 可选手机采音

1. Mac 需要 libopus 和 BlackHole 2ch。Homebrew 用户可运行 `brew install opus`。从 BlackHole 官方发行渠道安装 2ch 驱动，依安装器提示完成授权。安装后重启 NT9 Host，使用真实执行和上面的 dual 配置。
2. 仅在豆包的麦克风设置选择 BlackHole 2ch，系统默认输入输出保持原样。
3. 手机浏览器需支持麦克风与 WebCodecs Opus。打开 Settings → Test mic，允许采音，说话 5 秒。帧数和峰值应变化。试音只证明音频抵达 Mac 解码器。
4. 在声音设置选择 Phone。保持网页可见，在空白文档短按、说一句话、再短按，检查首尾字和停止状态。再试按住说话。单次约 149 秒上限。断线后需手动重新开始。
5. 恢复 Mac 采音时把 NT9 改回 Mac，并在豆包恢复自动检测或指定 Mac 耳机。

## 5. Wi-Fi、蓝牙与其他快捷操作

- Wi-Fi 和 iPhone Safari 使用可信内网 HTTPS。用 Mac 实际私网地址替换示例，运行 `node bin/nt9.mjs cert 192.168.1.20`，再用 `node bin/nt9.mjs start --lan 192.168.1.20 --usb --ble` 替换原启动命令。只将 .nt9/tls/nt9-ca.crt 安装到自己的手机，核对证书来源，绝不分发私钥。打开终端给出的 HTTPS 地址。USB 与 HTTPS 可能需分别配对。
- 蓝牙先经 USB 或 HTTPS 加载并缓存页面。Android Chrome 进入 Settings → Connection → Bluetooth 选择 NT9，完成系统要求的确认。蓝牙传控制、状态和可选音频。系统授权未保留时需重新选择。
- Magic Key 左滑到第二页。Settings → Magic Key → Custom · 3×3 可选应用、快捷键或短语。正文和按键名在 Mac 输入。短按输入，长按 500 ms 带回车。若无法确认旧草稿，可能重复输入全文，请先看前台内容。
- 浏览器、编辑器按设备实际安装选择。桌面回切使用 Workspace 空闲第九格或 250 ms 内双击。Input 单击触控板、300 ms 内双击键盘。触控板按住 Left 后用另一指拖选，Back 返回。

## 6. 排障和回滚

| 现象 | 检查顺序 |
| --- | --- |
| 配对成功但按键无效 | status 查 dryRun 和 active，doctor 查辅助功能，确认目标窗口可编辑且非密码框 |
| 听写能亮灯但没有文字 | 直接试实体热键，检查当前输入法、麦克风权限及豆包输入源，确认停止后再看结果 |
| 拔插后不能连接 | 确认 adb devices 为 device，重做 reverse，检查 9909 端口、同一浏览器地址和其他已连接页面 |
| 更换版本 | 先停止旧 Host，保留旧目录。新目录默认使用独立状态。需要沿用时将 NT9_HOME 指向原状态目录的绝对路径，勿同时启动两份 |

停止服务用 `node bin/nt9.mjs stop`。恢复配置时将上面打印的备份复制回原 config.json，再运行 doctor。不要上传 .nt9、证书私钥、设备登记或个人短语。
