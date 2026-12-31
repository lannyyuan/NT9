#!/bin/bash
set -eu
mkdir -p .transfer/monterey
cd .transfer/monterey
export PATH=$HOME/homebrew/bin:/opt/homebrew/bin:$PATH
n=node-v22.24.0-darwin-x64
curl -fsSL --retry 2 --max-time 120 "https://nodejs.org/dist/v22.24.0/$n.tar.gz" -o "$n.tar.gz"
echo 'c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741  node-v22.24.0-darwin-x64.tar.gz' | shasum -a 256 -c -
tar -xzf "$n.tar.gz" "$n/bin/node" "$n/LICENSE"
"$n/bin/node" -p 'process.arch+" "+process.version'
file "$n/bin/node"
curl -fsSL --max-time 80 https://ftp.osuosl.org/pub/xiph/releases/opus/opus-1.6.1.tar.gz -o opus.tgz || curl -fsSL --max-time 80 https://github.com/xiph/opus/releases/download/v1.6.1/opus-1.6.1.tar.gz -o opus.tgz
echo '6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1  opus.tgz'|shasum -a 256 -c -
tar xzf opus.tgz
cmake -S opus-1.6.1 -B opus-build -DCMAKE_OSX_ARCHITECTURES=x86_64 -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0 -DCMAKE_BUILD_TYPE=Release -DOPUS_BUILD_PROGRAMS=OFF -DOPUS_BUILD_TESTING=OFF -DOPUS_BUILD_SHARED_LIBRARY=OFF -DCMAKE_INSTALL_PREFIX="$PWD/opus-x64"
cmake --build opus-build -j 3
cmake --install opus-build
