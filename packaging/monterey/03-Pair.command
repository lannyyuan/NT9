#!/bin/bash
source "$(dirname "$0")/common.sh"
run status >/dev/null 2>&1 || { echo "请先运行 02-Start.command";exit 1; }
exec "$ROOT/runtime/Pair"
