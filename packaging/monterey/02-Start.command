#!/bin/bash
source "$(dirname "$0")/common.sh"
check_nt9
prepare
if run status >/dev/null 2>&1;then echo 'Mac-Intel 已启动。';exit 0;fi
if [[ -f "$NT9_HOME/doubao-prev" ]];then runtime/nt9-doubao mac "$NT9_HOME/doubao-prev" || echo '请核对豆包输入源';fi
echo '请保留本窗口。首次配对在 iPhone 选择 Mac-Intel → Bluetooth。终端输入 q 并回车可停止。'
if [[ ! -s "$NT9_HOME/devices.json" ]];then
 (for i in {1..35}; do if run status >/dev/null 2>&1;then exec "$ROOT/runtime/Pair";fi;sleep .5;done) &
fi
exec "$ROOT/runtime/node" "$ROOT/bin/nt9.mjs" start --port 9912 --ble --usb
