# Virtual NT9 · 手机采音
Created 2026-12-27 UTC+8
Updated 2026-12-27 20:04 UTC+8 · Mac 音频接入复核

Updated 2027-01-01 20:42 UTC+8 · [M4 + UU 远程无回声快速复测](../docs/M4-UU-Quick-Retest.md)

**M4 原生客户端复测**请使用上方清单。Windows 单独静音 GameViewer，UU 关闭麦克风转发。M4 主机配置为右 Option 长按。下文保留早期网页端的右 Command 方案。

Updated 2027-01-02 15:49 UTC+8 · [统一回归与证据边界](../PROCESSING.md)

## 早期浏览器验证
小米 Chrome 在 NT9 设置里选「麦克风」。先点「试音 5 秒」，首次按浏览器提示允许麦克风。接收帧数与峰值来自 Mac 解码器。试音不启动豆包，也不向音频设备播放。结束或断开后释放手机麦克风。重新连接不会重启录音。

要用手机听写，Mac 需要 BlackHole 2ch，豆包语音输入的麦克风选择 BlackHole 2ch。不要改系统默认输入或输出。NT9 设置中选手机，短按 Dictate 开始或停止，按住则松手结束。手机模式单次限时约 149 秒，Mac 端用豆包的右 Command 按住模式控制，丢失音频约 1.6 秒即释放。手机端需保持页面可见。回到 Mac 麦克风时，NT9 选择 Mac，豆包麦克风恢复「自动检测」，原右 Option + Space 和右 Command 的快捷键不变。

## 实现与边界
三种连接使用同一对已配对的控制端与 Host。浏览器通过 getUserMedia 和 WebCodecs 采集 48 kHz 单声道 Opus，打包两个编码帧。USB 走现有 ADB reverse WebSocket，Wi-Fi 使用现有 HTTPS/WSS，均为 24 kbps、20 ms 帧。蓝牙走加密 GATT，6.8 kbps、60 ms 帧，每包 120 ms。拥塞时丢弃积压数据。该实现为虚拟硬件验证。正式硬件优先使用系统可枚举的 USB Audio Class、蓝牙 HFP 输入设备。Wi-Fi 继续使用 Host 桥接。

Mac 依赖 libopus 和系统 CoreAudio，接收端只写 BlackHole 2ch，找不到它时拒绝手机听写，试音可用。不写录音文件。豆包是否取用了正确的输入需要独立验证。试音不会改变豆包的麦克风设置。

## 验证
- 核心及网关 39 项通过。Chromium 三路径合成音测试均通过，包含模拟 GATT 和断线关闭采集检查。
- 小米 8 到 Mac M4 的合成音走真实线路。USB 与 Wi-Fi 均回报到第 30 帧，分别发出 32 帧，计数按批次回传。BLE 第一版有积压，调整后 80 帧全部确认。控制脚本通过 ADB 启动，BLE 音频走 GATT，未做拔线和无线干扰测试。
- 试音与真实人声听写验收分开。合成音未开启麦克风，未验证实际识别率、首尾字或长期稳定性。临时验证文件在 .nt9/mic 中。

## Mac 接入复核
- 935605e，Core Audio 重载后 BlackHole 2ch 探测返回 0。系统默认输入仍为 USB PnP Sound Device，输出 UGREEN。
- 直接向 nt9-mic 输入 30 帧合成 Opus，启用真实 AudioQueue 输出，末次 level 30 5，正常退出。未回录或验证豆包转写。
- 豆包设置重新打开后确认为 BlackHole 2ch。小米 8 USB 页面经 Host 探测后选中手机，Chrome 权限为 prompt。首次请在设置中试音并允许麦克风。独立 Wi-Fi 站点可能需另选音源及授权。
