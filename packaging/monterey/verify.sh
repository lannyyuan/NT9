#!/bin/bash
# Offline only. Do not call any packaged executable.
set -euo pipefail
cd "$(dirname "$0")/../.."
root="$PWD"
cd .transfer/monterey/NT9-Intel-Unified-Monterey
shasum -a 256 -c SHA256SUMS --quiet
for f in runtime/node runtime/Pair runtime/nt9-{helper,mic,doubao} runtime/NT9Bluetooth.app/Contents/MacOS/NT9Bluetooth;do
  test -x "$f"
  lipo -verify_arch x86_64 "$f"
done
codesign --verify --strict runtime/NT9Bluetooth.app
python3 - "$root" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
files={str(p) for p in Path('.').rglob('*') if p.is_file()}
manifest={line.split('  ',1)[1] for line in Path('SHA256SUMS').read_text().splitlines()}
assert files==manifest|{'SHA256SUMS'}
for f in files:
 p=Path(f)
 assert not p.is_symlink() and '.nt9' not in p.parts and not f.endswith(('.pem','.key','.log','.local.json','.jks','.p12','devices.json')),f
 if p.parts[0] in ('bin','server','client'):
  assert p.read_bytes()==(root/p).read_bytes(),f
print('PASS Intel x86_64, BLE signature, package inventory, source and checksums',len(manifest))
PY
