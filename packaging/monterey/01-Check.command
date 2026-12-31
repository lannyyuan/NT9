#!/bin/bash
source "$(dirname "$0")/common.sh"
check_nt9
prepare
run doctor
echo "请确认辅助功能、发送按键可用。未安装的 CLI 不影响 Phone Mic。"
if [[ "${audio_missing:-0}" == 1 ]];then exit 2;fi
