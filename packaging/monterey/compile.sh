#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
d="$PWD/.transfer/monterey"
out="$d/out"
mkdir -p "$out"
flags=(-swift-version 5 -target x86_64-apple-macos12.0 -O -module-cache-path "$d/mc")
for name in nt9-helper nt9-doubao; do
  echo "Compiling $name"
  swiftc "${flags[@]}" native/$name.swift -o "$out/$name"
done
swiftc "${flags[@]}" packaging/monterey/Pair.swift -o "$out/Pair"
swiftc "${flags[@]}" native/nt9-ble.swift -o "$out/NT9Bluetooth"
for exe in "$out"/*;do codesign -f -s - "$exe";file "$exe";done
