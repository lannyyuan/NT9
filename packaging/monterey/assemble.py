"""Build a clean Intel deployment tree. Copy no developer accounts or runtime state."""
from pathlib import Path
import hashlib,shutil,subprocess,json,os,plistlib
base=Path(__file__).resolve().parents[2]
os.chdir(base)
d=Path('.transfer/monterey')
dest=d/'NT9-Intel-Unified-Monterey'
# Never reuse a deployment tree that might contain local state.
if dest.exists() or dest.is_symlink():
 raise SystemExit('Choose a clean staging directory. Existing output preserved: '+str(dest))
dest.mkdir()
def cp(a,b):
 p=dest/b;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(a,p)
def write(path,text):
 (dest/path).write_text(text)
for path in ['bin/nt9.mjs','bin/setup-usb.mjs','config/default.json','config/agents.tmux.conf','native/launch-ble.sh','package.json']:
 cp(path,path)
for folder in ['server','client']:
 for path in Path(folder).rglob('*'):
  if path.is_symlink() or path.name.endswith('.local.json') or '.nt9' in path.parts: raise ValueError('unexpected local file: '+str(path))
  if path.is_file() and (path.suffix in ['.mjs','.js','.json','.css','.html'] or path.name=='LICENSE'):cp(path,path)
for tool in ['nt9-helper','nt9-mic','nt9-doubao','Pair']:
 cp(d/'out'/tool,'runtime/'+tool)
node=d/'node-v22.24.0-darwin-x64'
cp(node/'bin/node','runtime/node')
cp(node/'LICENSE','licenses/Node.txt')
cp(d/'opus-1.6.1/COPYING','licenses/Opus.txt')
cp('server/vendor/ws/LICENSE','licenses/ws.txt')
app='runtime/NT9Bluetooth.app'
cp(d/'out/NT9Bluetooth',app+'/Contents/MacOS/NT9Bluetooth')
info=plistlib.loads(Path('native/ble-app.plist').read_bytes())
info.update(CFBundleIdentifier='local.nt9.intel.ble',NT9BLEName='NT9-I')
(dest/app/'Contents/Info.plist').write_bytes(plistlib.dumps(info))
subprocess.run(['codesign','-fs','-',dest/app],check=True)
config=json.loads(Path('config/default.json').read_text())
config['hostName']='Mac-Intel'
config['dictate'].update(mode='dual',hotkey='rightalt+space',holdHotkey='rightalt')
write('config/default.json',json.dumps(config,ensure_ascii=False,indent=2)+'\n')
write('config/host.yaml','dictate:\n  hotkey: rightalt+space\n  holdHotkey: rightalt\n')
for x in Path('packaging/monterey').glob('*.command'):
 cp(x,x.name);(dest/x.name).chmod(0o755)
for x in ['common.sh','README.md']:
 cp('packaging/monterey/'+x,x)
paths=[p for p in dest.rglob('*') if p.is_file() and p.name not in ['SHA256SUMS','.DS_Store']]
assert not any('.nt9' in p.parts or p.suffix in ['.pem','.mobileprovision','.log','.key'] for p in paths)
# Refuse to ship patched or stale application source.
for p in paths:
 rel=p.relative_to(dest)
 if rel.parts[0] in ('bin','server','client') and (not rel.is_file() or rel.read_bytes()!=p.read_bytes()):
  raise ValueError('unexpected packaged source: '+str(rel))
write('SHA256SUMS',''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p.relative_to(dest))+'\n' for p in sorted(paths)))
