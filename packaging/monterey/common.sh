set -euo pipefail
umask 077
cd "$(dirname "$0")"
ROOT="$(pwd -P)"
export NT9_HOME="$HOME/Library/Application Support/NT9-Intel"
export PATH="$ROOT/runtime:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
unset NODE_OPTIONS NODE_PATH NT9_DISCOVERY NT9_USB_FORWARD_PORT
run(){ "$ROOT/runtime/node" "$ROOT/bin/nt9.mjs" "$@"; }
check_nt9(){
  local ver
  ver="$(sw_vers -productVersion)"
  echo "NT9 · Mac-Intel  |  macOS $ver  |  $(uname -m)"
  if [[ "$(uname -m)" != x86_64 || "${ver%%.*}" -lt 12 ]]; then
    echo "需要 Intel Mac，macOS 12 或以上。"; return 1
  fi
  if ! /usr/bin/shasum -a 256 -c SHA256SUMS --quiet;then echo "文件校验失败，请重新解压。";return 1;fi
  for f in runtime/node runtime/Pair runtime/nt9-helper runtime/nt9-mic runtime/nt9-doubao runtime/NT9Bluetooth.app/Contents/MacOS/NT9Bluetooth; do
    [[ -x "$f" ]] && /usr/bin/file "$f" | grep -q x86_64 || { echo "缺失或架构错误 $f";return 1; }
  done
  /usr/bin/codesign --verify --strict runtime/NT9Bluetooth.app
  runtime/node -e 'if(process.arch!=="x64")process.exit(1); console.log("OK  Node "+process.version+" · "+process.arch)'
  echo "OK  完整性和架构"
  if runtime/nt9-mic --probe;then echo "OK  BlackHole 2ch";else echo "缺少 BlackHole 2ch。Phone Mic 需要此驱动。"; audio_missing=1;fi
  if [[ -d '/Library/Input Methods/DoubaoIme.app/Contents/Applications/DoubaoImeSettings.app' ]];then echo "OK  豆包输入法";else echo "请安装并启用豆包输入法。";audio_missing=1;fi
  if pgrep -x UURemoteServer >/dev/null || pgrep -x UURemote >/dev/null;then echo "注意：检测到 UU 进程。对照实验请退出 UU。";fi
  if [[ "${audio_missing:-0}" == 1 ]];then echo '语音条件未齐；仍可配对并测试按键。';fi
}
prepare(){
 mkdir -p "$NT9_HOME"
 if [[ ! -e "$NT9_HOME/host.yaml" ]];then cp -n config/host.yaml "$NT9_HOME/host.yaml";fi
 if [[ ! -e "$NT9_HOME/config.json" ]];then cp -n config/default.json "$NT9_HOME/config.json";fi
}
