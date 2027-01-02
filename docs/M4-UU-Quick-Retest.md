# M4 听写无回声快速复测 · WinPC + UU 远程（方案 B）
Created 2027-01-01 20:40 UTC+8 · Updated 2027-01-01 20:40 UTC+8

**Owner 已通过本轮实测。** Windows 单独静音 UU，关闭 UU 远程麦克风。保留远程画面和键鼠。其他 Windows 应用仍能出声。此方案会同时静音经 UU 传回的音乐、视频和提示音。

## 复测前只核对这四项

| 位置 | 应看到的状态 |
|---|---|
| WinPC → 设置 → 系统 → 声音 → 音量合成器 → 应用 | 当前输出设备下，**网易 UU 远程 / GameViewer.exe 已静音**。若找不到该行，先连上 M4。保留 Windows 主音量及其他应用的设置。|
| Windows 上的 UU 远控窗口 | 点击标题栏麦克风按钮，直到图标带斜杠。已带斜杠就不要再点。保留画面和键鼠，不依赖「被控端静音」。|
| M4 → 系统设置 → 声音 | 输入为本地麦克风，本轮为 USB PnP Sound Device。输出保持原设备。若仍是 UU 远程虚拟音频设备，先确认关的是麦克风转发。|
| NT9 → M4 → BLE | 使用原有配对。Phone Mic 时豆包读取 BlackHole 2ch，Mac Mic 时恢复本地输入。不要把 BlackHole 设为全系统默认。豆包双快捷键为轻点右 Option + 空格、长按右 Option。|

切换耳机、音箱、重新连接 UU 或升级客户端后，优先复核前两项。上次系统音量 23%、UU 音量滑块 69% 仅供核对。**看静音标志，不用照抄音量百分比。** Windows 的应用静音可能影响同一 UU 播放会话的其他远控窗口。

## 一分钟复测

保持 UU 连着 M4，手机在前台。先记下时间，在 M4 空白文本框放好光标。首次直接听写，避免提前试音掩盖首轮延迟。

1. **Phone Mic 轻点**。点 Dictate，说「第一句，手机轻点」，再点一下。单独记录首次等待和是否漏首字。
2. **Phone Mic 长按**。按住说「第二句，手机长按」，松开。再轻点一轮，检查能否连续使用。
3. **Mac Mic**。切回本机麦克风，各做一次轻点和长按。确认没把 UU 虚拟麦克风当作本机输入。
4. **验收**。逐句核对能出字、松手或再点后停止、没有重复输入、没有从 WinPC 听见自己说话。播放一条本地普通应用提示音，确认其他声音仍正常。记录首次与后续耗时，区分重试成功和最终失败。

## 核对本轮记录

在 M4 研发工作树根目录执行以下只读命令。默认只列最近十分钟的采音事件，时间按 UTC+8 显示。保留最新试音的开始时间，避免把历史成功算入本轮。没有记录时先检查目标主机与连接。

```sh
node - <<'JS'
const fs = require('node:fs')
const from = Date.now() - 10 * 60 * 1000
const lines = fs.readFileSync('.nt9/metrics.jsonl', 'utf8').split('\n')
const rows = []
for (const line of lines) {
  if (!line.trim()) continue
  let r
  try { r = JSON.parse(line) } catch { continue }
  const at = Date.parse(r.at)
  if (!(at >= from) || r.kind !== 'capture' || r.test) continue
  rows.push({
    time: new Date(at + 8 * 3600000).toISOString().slice(11, 19),
    source: r.source, gesture: r.gesture, result: r.capture ?? r.event,
    attempt: r.attempt, ms: r.captureMs ?? r.ms, frames: r.receivedFrames,
    missing: r.missingPackets, droppedMs: r.droppedMs
  })
}
if (rows.length) console.table(rows)
else console.log('No capture events in this time window.')
JS
```

手机端看 `verified`、实际有帧、丢包与丢弃时长。Mac 端按 `active / verified` 与 `stop / stopped` 配对，`retry` 只算同次重试。WinPC 复核 UU 独立静音且无活动麦克风会话。能否出字、有没有回声由实际体验确认。

## 2027-01-01 验收对照（北京时间）

iPhone 通过 BLE 连接 M4，Host 自报 13.1，已撤回 13.2.2 采音优化。Windows UU 4.52.0.7792，M4 UU 4.53.0。

| 开始时间 | 输入与手势 | 确认采音 | 结果 |
|---|---|---:|---|
| 11:29:45 | Phone Mic 轻点 | 2459 ms | 首次占用，重试成功，92 帧 |
| 11:30:02 | Phone Mic 长按 | 319 ms | 86 帧 |
| 11:30:11 | Phone Mic 轻点 | 318 ms | 86 帧 |
| 11:30:31 | Mac Mic 轻点 | 376 ms | 激活后正常停止 |
| 11:30:42 | Mac Mic 长按 | 1428 ms | 重试成功，松手停止 |
| 11:30:52 | Mac Mic 轻点 | 379 ms | 确认后正常停止 |

Phone Mic 合计 132 包、264 帧，丢包、欠载和丢弃时长均为零。WinPC 每 5 秒检查一次，仅记录状态变化。11:26:56 已静音、麦克风未活动，下一条变化在 12:41:51，期间无解除静音或启用麦克风记录。M4 的 UU 音频采集在试音时仍有帧。Owner 确认两种手势均可用且无回声。首次采音速度单独跟踪，以上时延为基线观测值。

复测记录建议保留日期、连接方式、两项 UU 状态、输入源、手势、首轮和后续延迟、重试、缺包、出字、回声及其他应用播放情况。无需保存语音或听写正文。
