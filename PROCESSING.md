# NT9 · 统一工程基线与交接
Created 2027-01-01 20:42 UTC+8 · Updated 2027-01-01 20:42 UTC+8
Updated 2027-01-02 15:49 UTC+8 · 从 M4 听写交接扩展为三主机源码、打包与回归记录

## 工程入口和运行边界

以 GitHub 与 NUC 的 `main` 为统一源码入口。本轮从 `c423306` 合入 M4 已验收功能。发布源码与设备部署分开。现场安装、服务进程和配对保持原样。

| 范围 | 路径和状态 |
|---|---|
| 工程根目录 | M4 的 `~/work/NT9`。运行测试前用 `git rev-parse --show-toplevel` 核实当前工作树。 |
| 本轮集成 | `~/work/NT9/.transfer/unified-270102.AhauDL/src`，分支 `nt9/unified-20270102`。隔离日志留在上一级。 |
| M4 运行副本 | `~/work/NT9/.transfer/r5`，端口 9910。合并时本地 main 为 `85c6699` 加 19 项修改和 29 项新增。此目录仍提供服务，不能直接覆盖、清空或拉取。外层 9909 独立。 |
| M4 数据 | 运行副本内 `.nt9/` 保存运行状态和配对，`~/.config/ana/host.yaml` 保存快捷键。USB 指定设备来自本机环境变量 `NT9_M4_MI8`。 |
| Leo | `~/.local/opt/nt9-r5`，`~/.config/systemd/user/`，`~/.config/nt9/leo.env`，`~/.config/ana/host.yaml`。配对和 TLS 仅保存在 Leo。参见 [Leo 记录](docs/Leo-Android-13.3.9.md)。 |
| Mac Intel | `~/Library/Application Support/NT9-Intel` 保持独立。沿用原终端启动方式。见 [Monterey 模板](packaging/monterey/README.md)。 |
| 手机 | 见 [客户端说明](mobile/README.md)。签名材料、hosts.local.json、各平台 wifi.local.json、设备标识、原始日志及录音均不入库。 |

## 已整合和保留内容

- Android 13.3.9 与 iOS 13.4 沿用已验收客户端。Android 13.1 的语言和主题处理已有更新实现。旧版本号、旧启动提示与旧包路径不回填。
- M4 使用 13.3.5-M4 的 USB 映射检查、明确授权、音源切换、采音确认、会话编号、音频缓冲和统计。M4 的确认只接受本次对话框复核后的请求。Leo 在确认时重新检查线缆，并在 USB 就绪后返回蓝牙路由提示。两端独立校验身份。
- Leo 保留按 YAML 选择听写程序、监控桌面和检查采音流的逻辑。仅授权当前程序的音频路由。蓝牙键盘出字由 Owner 确认，蓝牙听写已有完成记录。262 帧零丢包来自 Wi-Fi。蓝牙传输 Phone Mic 和所有重连均在五秒内仍未验收。
- [M4 与 UU 无回声复测](docs/M4-UU-Quick-Retest.md)沿用 Windows 单独静音 GameViewer 和关闭远程麦克风。原始指标在 M4 运行副本的 `.nt9/metrics.jsonl`。旧监控及回退前备份在 `.transfer/b1322/deploy.QaFUoG/`。
- 保留稳定版首次占用时原有的一次重试。首次采音加速实验仍在 M4 运行副本的 `.transfer/b1322/first-capture.MP4kEH/`，未纳入代码、构建或部署。首次 2.49 秒属于历史样本。
- Intel 只维护 Monterey 模板。旧 B10 目录、早期验收草稿和 TestFlight 草稿留在原工作树。未将独立 Intel 13.3.2 现场 USB 和 Wi-Fi 扩展视为已由此模板重建。

## 隔离回归

在干净的 Git 工作树中准备 Node、Playwright Chromium 和 WebKit。下列命令使用临时状态和模拟设备。不要从正在服务的工作树运行。不要将主机实测脚本、安装脚本或配对操作加入离线回归。

```sh
set -eu
export NT9_HOME="$(mktemp -d)"
unset NT9_M4_MI8 NT9_SERIAL NT9_SERVICE NT9_BLE
npm test
npm run test:server
npm run test:mobile
node test/portable/leo-usb-check.mjs
python3 test/portable/leo-mic-route.py
bash mobile/ios/tests/host-selection.sh
bash mobile/ios/tests/mic-guard.sh
node docs/verify-readmes.mjs
```

M4 使用本机 Opus 开发库离线回放，无需真实录音。

```sh
set -eu
out="$(mktemp -d)"
for f in test/host/*replay.c; do
  clang -O2 -I/opt/homebrew/include -L/opt/homebrew/lib "$f" -lopus -framework CoreAudio -framework AudioToolbox -framework CoreFoundation -o "$out/check"
  "$out/check"
done
```

| 2027-01-02 隔离验收 | 结果 |
|---|---|
| 单元、服务端、移动端 | 109、27、63 项通过。移动端含 Chromium 与 WebKit 的插线通知、手动配对框默认状态和过期音源回执。 |
| Leo | 7 项模拟采音路由通过。USB 取消、拔线、超时、断开、同一身份跨三通道检查通过。 |
| 采音与客户端 | 三个 C 回放程序通过，覆盖 53 个抖动位置、12 个 HAL 场景及 84 帧队列回放。Swift 主机选择及音频保护通过。 |
| Intel | x86_64 离线编译、临时签名及 78 项包文件核验通过。未启动、安装或现场验证。 |

后续部署须单独安排。保留当前主机的系统授权、配置、签名与配对，再按主机分开验收。
