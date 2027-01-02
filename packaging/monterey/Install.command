#!/bin/bash
source "$(dirname "$0")/common.sh"
check_nt9
dest="$HOME/Applications/NT9-Intel-Unified-Monterey"
if [[ "$ROOT" != "$dest" ]];then
 if [[ -e "$dest" ]];then echo "已存在 $dest，未覆盖。请在该目录运行 01-Check.command。";exit 1;fi
 mkdir -p "$HOME/Applications"
 ditto "$ROOT" "$dest"
fi
echo "已安装至 $dest"
open "$dest"
exec "$dest/01-Check.command"
