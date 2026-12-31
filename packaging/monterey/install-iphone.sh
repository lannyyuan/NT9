#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="$HOME/homebrew/bin:/opt/homebrew/bin:$PATH"
echo '请连接并解锁 iPhone 13。覆盖安装 NT9 Build 12，保留数据。'
dc=/Library/Developer/PrivateFrameworks/CoreDevice.framework/Versions/A/Resources/bin/devicectl; export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer; id=$("$dc" list devices --timeout 8 --json-output - --quiet |python3 -c 'import sys,json;s=[x for x in json.load(sys.stdin)["result"]["devices"] if x["connectionProperties"].get("transportType") in ("wired","localNetwork") and x["hardwareProperties"].get("productType")=="iPhone14,5"];assert len(s)==1,"请检查 USB 和设备信任"; print(s[0]["identifier"])') || exit 1;
app="$PWD/mobile/build/ios/b12/Signed/Build/Products/Release-iphoneos/NT9.app"
bash mobile/ios/tests/preflight.sh "$app" iphoneos signed
"$dc" device info lockState --device "$id" --timeout 8 |grep -qi 'passcodeRequired: false' || { echo '请解锁后重新运行';exit 1; }
"$dc" device install app --device "$id" "$app" --timeout 70
"$dc" device info apps --device "$id" --filter "bundleIdentifier == 'app.nt9.remote'" --timeout 7|tail -3 |grep -E 'app\.nt9\.remote +[^ ]+ +12(\.0)? *$'
echo '已回读确认 Build 12'
"$dc" device process launch --terminate-existing --device "$id" --timeout 12 app.nt9.remote
