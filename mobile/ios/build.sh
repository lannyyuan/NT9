#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-iOS Simulator}" in
  iOS) platform=iOS; sdk=iphoneos ;;
  'iOS Simulator') platform='iOS Simulator'; sdk=iphonesimulator ;;
  *) echo 'Expected iOS or iOS Simulator' >&2; exit 2 ;;
esac
out="$PWD/build/ios/b13.4"
mkdir -p "$out"
node bundle.mjs ios
xcodebuild -project ios/NT9.xcodeproj -scheme NT9 -configuration Release \
  -destination "generic/platform=$platform" -derivedDataPath "$out/Derived" \
  -disableAutomaticPackageResolution CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  ARCHS=arm64 build 2>&1 | tee "$out/$sdk.log"
bash ios/tests/preflight.sh "$out/Derived/Build/Products/Release-$sdk/NT9.app" "$sdk"
