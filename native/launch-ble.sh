#!/bin/bash
# LaunchServices attributes the pairing prompt to the GUI app.
set -eu
umask 077
d=$(mktemp -d "${TMPDIR:-/tmp}/nt9-ble.XXXXXXXX")
trap 'unlink "$d/in"; unlink "$d/out"; rmdir "$d"' EXIT
mkfifo "$d/in" "$d/out"
exec 3<&0
cat <&3 >"$d/in" &
cat <"$d/out" &
open -n -W -i "$d/in" -o "$d/out" "$1"
