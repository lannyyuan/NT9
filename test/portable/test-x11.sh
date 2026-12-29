#!/bin/sh
set -eu
tmp=$(mktemp -d)
cleanup(){
 if [ -n "${server:-}" ]; then kill "$server" 2>/dev/null || true; fi
 rm -f "$tmp/auth" "$tmp/observe" "$tmp/events" "$tmp/num"
 rmdir "$tmp"
}
trap cleanup EXIT
cc test/portable/observe.c -lX11 -o "$tmp/observe"
unset WAYLAND_DISPLAY XDG_SESSION_TYPE
export XAUTHORITY="$tmp/auth"
touch "$XAUTHORITY"
cookie=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
xauth add :99 . "$cookie"
Xvfb -displayfd 3 -nolisten tcp -auth "$XAUTHORITY" -screen 0 800x600x24 3>"$tmp/num" &
server=$!
for i in $(seq 1 100); do [ ! -s "$tmp/num" ] || break; sleep .05; done
test -s "$tmp/num"
export DISPLAY=":$(cat "$tmp/num")"
xauth add "$DISPLAY" . "$cookie"
"$tmp/observe" > "$tmp/events" &
observer=$!
for i in $(seq 1 100); do grep -q ready "$tmp/events" && break; sleep .05; done
grep -q ready "$tmp/events"
NT9_TEST_XVFB=1 node --test test/portable/host.test.mjs
rc=0
wait "$observer" || rc=$?
cat "$tmp/events"
exit "$rc"
