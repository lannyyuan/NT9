# NT9 R6 局域网发现与切换
Created 2026-12-29 12:29 UTC+8

在已配对的 /r6 中点顶部主机名，或打开设置中的 Host。列表按需搜索，只有当前主机带勾。需要更新时点刷新。设备名由 Host 提供，首次连接必须核对地址、证书与配对号码。发现结果不授予控制权。

## 启动

以下是本次部署的参数示例。替换成本机私网 IPv4 和端口。Mac 使用状态目录下 tls，Leo 使用 leo/tls。每台主机单独生成证书，地址须匹配证书 IP。保留已有设备注册表，切勿共享私钥。

    NT9_DISCOVERY=1 node bin/nt9.mjs start --lan 192.168.50.234 --port 9910 --usb
    NT9_DISCOVERY=1 NT9_USB_FORWARD_PORT=9911 bin/leo --live --lan 192.168.50.222 --port 9909

USB_FORWARD_PORT 只声明手机端转发端口，实际转发由接线设备负责。Wi-Fi 使用各自的 HTTPS 地址，不经过这条转发。Chrome 按来源保存配对，USB 与 Wi-Fi 第一次需分别配对。切换前先在本机的 Connection 选择 Wi-Fi，可在拔线后继续使用该页面。

## 网络条件

仅在可信私网启用。允许同子网到 HTTPS 服务端口的 TCP 连接，以及 UDP 49919 的组播查询（239.255.99.19，TTL 1）和单播答复。主机名和端口在该网络中可被查询。访客网络隔离、组播过滤、VPN 路由可能导致列表为空，此时检查两台的直接 HTTPS 地址。列表中的 Recent 表示上次发现，不能证明当前在线。手机不扫描网段。

## 小米 8 验收

2026-12-29，Android Chrome，ADB reverse 测试前后均为空。通过 Host 列表依次连接 Leo、Mac M4、Leo、Mac M4，三次切换均进入 live，WebSocket 均为目标局域网 IP 的 wss 地址。USB 线仅供 CDP 调试，未做物理拔线瞬间自动迁移测试。
