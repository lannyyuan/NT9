# NT9 · Intel Mac Monterey
Created / 创建时间 2026-12-31 01:27 UTC+8
Updated / 修改时间 2026-12-31 18:33 UTC+8 · Build 12，蓝牙免输入配对、四位手动码与断线重连。
Updated / 修改时间 2026-12-31 20:51 UTC+8 · Build 13，切换前结束旧听写，确认豆包开始采音后再传输手机音频。
Updated / 修改时间 2026-12-31 21:47 UTC+8 · Build 13.1，验证主机和手机采音，按需重试一次，改善蓝牙音频缓冲。补回首次设置。

Updated / 修改时间 2027-01-02 15:46 UTC+8 · 统一源码与独立打包检查，保留原终端启动方式。

适用 Intel Mac，macOS 12 或更高版本。配套客户端为 iOS 13.4 和 Android 13.3.9。本次为内部测试包，原生工具采用本地临时签名，未经 Apple 公证。仅从可信来源安装。若系统阻止启动，请先核对来源和校验值，保留系统安全设置。

## 安装和启动

1. 解压后双击 Install.command，安装到 ~/Applications/NT9-Intel-Unified-Monterey。已有目录会保留。也可直接在解压目录运行 01-Check.command。包内已含 x86_64 Node.js 22.24.0、静态 Opus 1.6.1 和原生组件。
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

## 构建与验收边界

在源码根目录使用独立的 `.transfer/monterey/`。先准备 Node x64 与静态 Opus（已有依赖可以复用），再依次执行以下命令。

```sh
bash packaging/monterey/compile.sh
bash packaging/monterey/audio.sh
python3 packaging/monterey/assemble.py
bash packaging/monterey/verify.sh
```

构建只生成 `.transfer/monterey/NT9-Intel-Unified-Monterey/`，已有同名目录将保留并停止打包。构建与离线检查不会启动 NT9、访问手机或探测麦克风。驱动检查保留在现场验收的 01-Check.command。旧版 Intel B10 和 Monterey B12、B13.1 产物只作历史记录。

此处的标准启动脚本使用 BLE 和本机回环地址 9912。独立部署的 Intel 13.3.2 USB 和加密 Wi-Fi 扩展未包含在此模板中。保留原安装、启动方式、权限与配对。不要用该模板覆盖现场安装。另行使用 iOS 工具需要显式指定已签名的应用路径。
