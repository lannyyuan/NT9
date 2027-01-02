#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
export PATH="$JAVA_HOME/bin:$sdk/build-tools/33.0.2:$PATH"
jar="$sdk/platforms/android-34/android.jar"
out="$PWD/build/android"
mkdir -p "$out"
classes=$(mktemp -d "$out/classes.XXXXXX")
cp -R android/res "$classes/network"
node bundle.mjs android "$classes/network"
# Derive every launcher variant from the same artwork used by the iOS target.
# Keep host-side build tools and test classes out of classes.dex.
javac -d "$classes/tools" android/tools/Launcher.java
java -Djava.awt.headless=true -cp "$classes/tools" Launcher \
  ios/Assets.xcassets/AppIcon.appiconset/NT9.png "$classes/res"
aapt2 compile --no-crunch --dir "$classes/res" -o "$classes/identity.zip"
aapt2 compile --no-crunch --dir "$classes/network" -o "$out/res.zip"
aapt2 link -I "$jar" --manifest android/AndroidManifest.xml -A "$out/assets" -o "$out/base.apk" "$out/res.zip" "$classes/identity.zip"
javac --release 8 -classpath "$jar" -d "$classes" android/Main.java android/Dedicated.java
javac --release 8 -d "$classes/tests" android/Dedicated.java test/DedicatedTest.java android/tests/MicGuardTest.java
java -ea -cp "$classes/tests" app.nt9.remote.DedicatedTest
java -ea -cp "$classes/tests" app.nt9.remote.MicGuardTest
cd "$out"
d8 --min-api 26 --lib "$jar" --output . "$classes"/app/nt9/remote/*.class
zip -q base.apk classes.dex
zipalign -f 4 base.apk aligned.apk
test -f debug.jks
apk=NT9-b13.3.9.apk
export NT9_KEYSTORE_PASSWORD=${NT9_KEYSTORE_PASSWORD:-android}
apksigner sign --ks debug.jks --ks-pass env:NT9_KEYSTORE_PASSWORD --out "$apk" aligned.apk
apksigner verify --verbose "$apk"
cert() { apksigner verify --print-certs "$1" | grep 'certificate SHA-256 digest'; }
if test -f NT9-b13.3.8.apk; then
  old=$(cert NT9-b13.3.8.apk)
  test -n "$old" && test "$old" = "$(cert "$apk")" || exit 1
  echo "Build 13.3.8 and 13.3.9 certificate match"
fi
node ../../android/tests/verify-package.mjs "$apk" "$classes/res" NT9-b13.3.8.apk
echo "$PWD/$apk"
