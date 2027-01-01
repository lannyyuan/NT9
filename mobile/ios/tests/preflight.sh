#!/bin/bash
# Offline checks of the unsigned payload only. No identity, account or profile lookups.
set -euo pipefail
caller="$PWD"
cd "$(dirname "$0")/../.."
app=${1:-"$PWD/build/ios/b13.4/Derived/Build/Products/Release-iphoneos/NT9.app"}
[[ "$app" = /* ]] || app="$caller/$app"
sdk=${2:-iphoneos}
case "$sdk" in
  iphoneos) platform=iPhoneOS ;;
  iphonesimulator) platform=iPhoneSimulator ;;
  *) exit 2 ;;
esac
info="$app/Info.plist"
plutil -lint "$info" "$app/PrivacyInfo.xcprivacy"
get() { plutil -extract "$1" raw -o - "$info"; }
expect() { [[ "$(get "$1")" == "$2" ]] || { echo "Unexpected $1, expected $2" >&2; exit 1; }; }
expect CFBundleIdentifier app.nt9.remote
expect CFBundleVersion 13.4
expect CFBundleShortVersionString 1.0.0
expect CFBundleSupportedPlatforms.0 "$platform"
expect MinimumOSVersion 16.0
expect CFBundleIcons.CFBundlePrimaryIcon.CFBundleIconName AppIcon
for key in NSBluetoothAlwaysUsageDescription NSMicrophoneUsageDescription NSLocalNetworkUsageDescription; do
  [[ -n "$(get "$key")" ]]
done
for side in Left Right; do
  plutil -extract UISupportedInterfaceOrientations json -o - "$info" | grep -q "UIInterfaceOrientationLandscape$side"
done
[[ -s "$app/Assets.car" && -x "$app/NT9" ]]
mode=${3:-unsigned}
case "$mode" in
  signed) [[ -s "$app/embedded.mobileprovision" && -d "$app/_CodeSignature" ]]
          codesign --verify --strict --deep "$app" ;;
  unsigned) [[ ! -e "$app/embedded.mobileprovision" && ! -e "$app/_CodeSignature" ]] ;;
  *) exit 2 ;;
esac
cmp shared/PhoneAudio.js "$app/PhoneAudio.js"
lipo -verify_arch arm64 "$app/NT9"
[[ "$(find "$app/assets" -type f | wc -l)" -eq 6 ]]
for profile in 2 3 4; do
  for ext in url html; do
    cmp "build/ios/assets/$profile.$ext" "$app/assets/$profile.$ext"
  done
done
icon=ios/Assets.xcassets/AppIcon.appiconset/NT9.png
props=$(sips -g pixelWidth -g pixelHeight -g hasAlpha "$icon")
echo "$props"
grep -q 'pixelWidth: 1024' <<<"$props"
grep -q 'pixelHeight: 1024' <<<"$props"
grep -q 'hasAlpha: no' <<<"$props"
echo "PASS $platform arm64 app.nt9.remote 1.0.0 (13.4) $mode payload. Signing eligibility NOT checked."
