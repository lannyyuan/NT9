# NT9 · Intel Mac B12
Created / 创建时间 2026-12-31 01:27 UTC+8
Updated / 修改时间 2026-12-31 18:33 UTC+8 · Build 12，蓝牙免输入配对、四位手动码与断线重连。

适用 Intel Mac，macOS 12 或更高版本，iPhone 端 NT9 Build 12。本次为内部测试包，原生工具采用本地临时签名，未经 Apple 公证。仅从可信来源安装。若系统阻止启动，请先核对来源和校验值，保留系统安全设置。

## 安装和启动

1. 解压后双击 Install.command，安装到 ~/Applications/NT9-Intel-B12-Monterey。已有目录会保留。也可直接在解压目录运行 01-Check.command。包内已含 x86_64 Node.js 22.24.0、静态 Opus 1.6.1 和原生组件。
2. 先安装 BlackHole 2ch 和豆包输入法。启用豆包，长按设右 Option，免按设右 Option + 空格。根据系统提示为终端和 NT9 授予辅助功能及蓝牙权限。检查报告可通过 01-Check.command 重新运行。辅助功能变更后请退出再打开终端。未安装 CLI 不影响听写。
3. 退出 UU 远程，直接使用 Intel Mac 的显示器和键盘。双击 02-Start.command，保留终端。首次配对窗口会自动打开，之后用 03-Pair.command 重新打开。
4. iPhone 打开 NT9 → Settings → Connection → 当前主机 → Mac-Intel → Bluetooth。确认广播名 NT9-I。保持桌面配对窗口打开，直接轻点蓝牙配对。手动配对时输入窗口中的 4 位数字。系统弹出蓝牙核对请求时及时核对两端数字，再核对 NT9 自己的 6 位数字。仅当数字一致时点允许。配对码过期可在窗口刷新。若系统未弹窗，先确认允许 NT9Bluetooth 使用蓝牙。
5. 日常使用 02-Start.command。结束使用时在主机窗口输入 q 回车，或双击 04-Stop.command。配对和设置保存在 ~/Library/Application Support/NT9-Intel。不要复制其他主机的 .nt9 目录。

## 无 UU 验收

在文本编辑中新建空白文档。选择 Phone Mic，确认豆包输入源变为 BlackHole 2ch。保持手机前台，等计时开始后说话。每项记录识别文字、回响、首字延迟和是否丢尾字。

- [ ] 长按 Dictate 说“手机长按测试一二三”，松手自动结束。
- [ ] 轻点 Dictate 说“手机连续测试四五六”，再轻点结束。
- [ ] 切回 Mac Mic，确认豆包恢复原输入源。若手动改过音源，以手动设置为准。
- [ ] 切回原 M4 或 Leo，验证已有配对无需重新输入。

Intel 测试入口只走 BLE，不需要固定 IP 或开放局域网端口。主机只绑定本机回环地址 9912。M4 和 Leo 延用原配置。若无回响，仍需在原 M4 关闭 UU 做对照才能判断原因。遇到回响请立即停止听写。
