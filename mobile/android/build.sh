#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
export PATH="$JAVA_HOME/bin:$sdk/build-tools/33.0.2:$PATH"
jar="$sdk/platforms/android-34/android.jar"
node bundle.mjs android
out="$PWD/build/android"
classes=$(mktemp -d "$out/classes.XXXXXX")
aapt2 compile --dir android/res -o "$out/res.zip"
aapt2 link -I "$jar" --manifest android/AndroidManifest.xml -A "$out/assets" -o "$out/base.apk" "$out/res.zip"
javac --release 8 -classpath "$jar" -d "$classes" android/Main.java android/Dedicated.java
cd "$out"
d8 --min-api 26 --lib "$jar" --output . "$classes"/app/nt9/remote/*.class
zip -q base.apk classes.dex
zipalign -f 4 base.apk aligned.apk
test -f debug.jks
apk=NT9-b12.apk
export NT9_KEYSTORE_PASSWORD=${NT9_KEYSTORE_PASSWORD:-android}
apksigner sign --ks debug.jks --ks-pass env:NT9_KEYSTORE_PASSWORD --out "$apk" aligned.apk
apksigner verify --verbose "$apk"
cert() { apksigner verify --print-certs "$1" | grep 'certificate SHA-256 digest'; }
if test -f NT9-b4.apk; then
  old=$(cert NT9-b4.apk)
  test -n "$old" && test "$old" = "$(cert "$apk")" || exit 1
  echo "Build 4 and 12 certificate match"
fi
echo "$PWD/$apk"
