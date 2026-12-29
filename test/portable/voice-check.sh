#!/bin/bash
set -eu
test -f .transfer/voice.wav
old=$(pactl get-default-source)
ws=$(neodwmctl state|python -c "import sys,json;print(json.load(sys.stdin)['state']['curtag'])")
test "$ws" = 1
test -z "$(pactl list short source-outputs)"
tmp=$(mktemp -d)
src=$(pactl load-module module-pipe-source source_name=nt9mic file="$tmp/input" format=s16le rate=16000 channels=1)
cleanup(){
 pactl set-default-source "$old"
 if [[ -n "${audio:-}" ]]; then kill "$audio" 2>/dev/null||true;fi
 pactl unload-module "$src"
 if [[ -n "${editor:-}" ]];then kill "$editor" 2>/dev/null||true;fi
 neodwm-focus-key super+$ws
}
trap cleanup EXIT
pactl set-default-source nt9mic
pactl set-source-mute nt9mic 0
ffmpeg -nostdin -loglevel error -re -stream_loop -1 -i .transfer/voice.wav -ar 16000 -ac 1 -f s16le -y "$tmp/input" &
audio=$!
sleep 3
neodwm-focus-key super+9
sleep .3
bin/leo-editor --probe >editor.log 2>&1 &
editor=$!
sleep 1
node test/portable/voice.mjs
sleep 3
tail -5 editor.log
grep -Ei 'test|hello|world|three' editor.log
