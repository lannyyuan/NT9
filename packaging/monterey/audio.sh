#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
d="$PWD/.transfer/monterey"
clang -target x86_64-apple-macos12.0 -O2 -I"$d/opus-x64/include" native/nt9-mic.c "$d/opus-x64/lib/libopus.a" -framework CoreAudio -framework AudioToolbox -framework CoreFoundation -o "$d/out/nt9-mic"
codesign -f -s - "$d/out/nt9-mic"
otool -L "$d/out/nt9-mic"
codesign --verify --strict "$d/out/nt9-mic"
