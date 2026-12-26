# Virtual NT9 R2 · USB 初始设置与三种连接
Created 2026-12-26 17:46 UTC+8

## 一次启动

在已生成对应私网 IP 证书、Mac 与 Android 已在同一可信内网、adb 在 PATH 的情况下，运行以下命令。示例 IP 是本次 Mac M4 实测地址。

```sh
cd /Users/lanny/work/NT9
node bin/nt9.mjs start --lan 192.168.50.234 --setup-usb --ble --dry-run
```

首次使用只连接一台可信的 Android 手机。手机需允许这台电脑使用 USB 调试，Chrome 已完成首次启动。--setup-usb 仅在本次启动运行一次，未插线时等候约 60 秒。服务已在 --usb --lan 下运行时，可以单独执行 `node bin/setup-usb.mjs`。不需要每次打开时重新注册。停止服务用 `node bin/nt9.mjs stop`。USB 端口转发随物理断开失效，保留已有映射，不抢占冲突的端口。手工解除本项目的转发可用 `adb -d reverse --remove tcp:9909`。

## 初始化顺序

1. 通过 ADB reverse 建立 localhost 到 Mac 回环的映射。在手机 Chrome 打开本地入口，保存 HTML。只在指定的 NT9 页面核对待配对请求与可见页面的六位数字，一致后才确认。临时调试转发在初始化结束时移除。
2. 打开同一 Mac 的 LAN HTTPS 地址，复用已有授权或走相同的核对流程。成功后停留在 Wi-Fi，失败尝试回到 USB。此操作不配置 Wi-Fi 密码，也不会自动信任证书。两个地址对应两个浏览器源，服务端可看到两条记录。每次只允许一个活动控制端。若需撤销这部手机，分别撤销两条记录。
3. 进入设置 → 连接方式，或首次设置时选择 USB-C、蓝牙、Wi-Fi。USB 入口 http://localhost:9909/ 的本地副本是推荐的蓝牙启动入口。Chrome 缓存可能被用户清除，需重新插线加载。Wi-Fi 入口能联网不代表 Service Worker 已获准安装，查看本地界面缓存状态。
4. Mac 端 --ble 启动 CoreBluetooth 外设。用 `node bin/nt9.mjs status` 查看 bluetooth 字段。awaiting-permission 需在 Mac 同意系统蓝牙请求，advertising 表示已广播。首次在手机选择 NT9 并同意系统可能出现的授权提示。浏览器不支持 Web Bluetooth 时禁用该项。无需再输入 NT9 配对码。蓝牙仅传输认证、指令、状态和回执，不传网页。切换连接时清除未完成的指令。

## 本轮验证

- Mac M4 + 小米 8，USB 与 Wi-Fi 演练均已在线。重复初始化后配对记录仍为两条。USB 源缓存成功，LAN 源在本机 Chrome 注册离线脚本失败。不要通过关闭证书校验解决。
- Node 单元、服务、双浏览器共 53 项计数通过（含 2 个分组）。含断网加载和模拟 BLE 协议测试。此轮未对真实 Mac 派发操作。
- 蓝牙辅助程序已编译。实机蓝牙授权、GATT 连接、断线恢复及延迟仍需核对。未实施 Windows 适配或修改手机系统。
