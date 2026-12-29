import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const idPattern = /^(?:session-)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const archive = 'session.v4.jsonl.zstd';

// Resolve only the profile selected by the host. Never use a project path from a phone.
export function archiveFor(home, id) {
  if (!idPattern.test(id)) return null;
  const root = path.join(home, 'sessions');
  try {
    const matches = [];
    for (const entry of fs.readdirSync(root, {withFileTypes:true})) {
      if (!entry.isDirectory()) continue;
      const f = path.join(root, entry.name, id, archive);
      if (fs.statSync(f,{throwIfNoEntry:false})?.isFile() && fs.realpathSync(f) === f) matches.push(f);
    }
    return matches.length === 1 ? matches[0] : null;
  } catch { return null; }
}

// Decode only the first record. Stop before processing the conversation.
export async function sessionFolder(file, id) {
  if (!idPattern.test(id) || path.basename(path.dirname(file)) !== id || !zlib.createZstdDecompress) return null;
  const src = fs.createReadStream(file, {highWaterMark:8192});
  const stream = zlib.createZstdDecompress();
  src.on('error', e => stream.destroy(e));
  try {
    let buf = Buffer.alloc(0);
    for await (const chunk of src.pipe(stream)) {
      buf = Buffer.concat([buf,chunk]);
      const end = buf.indexOf(10);
      if (end < 0 && buf.length < 262144) continue;
      if (end < 0 || end > 262144) return null;
      const meta = JSON.parse(buf.subarray(0,end).toString());
      return meta.id === id && typeof meta.cwd === 'string' && path.isAbsolute(meta.cwd) &&
        fs.statSync(meta.cwd).isDirectory() ? meta.cwd : null;
    }
  } catch { return null; } finally { src.destroy(); stream.destroy(); }
  return null;
}

// The TUI launcher owns a child runtime. A --resume argument alone proves nothing.
export async function activeDsh(home, pid, run) {
  if (!Number.isSafeInteger(pid) || pid < 1) return null;
  const ps = await run('/bin/ps', ['-axo','pid=,ppid=']);
  if (!ps.ok) return null;
  const ids = new Set([pid]);
  const rows = ps.out.trim().split('\n').map(x=>x.trim().split(/\s+/).map(Number));
  for (let i=0;i<3;i++) for (const [child,parent] of rows) if (ids.has(parent)) ids.add(child);
  const files = await run('/usr/sbin/lsof', ['-nPw','-p',[...ids].join(','),'-Fn']);
  const found = new Set();
  for (const row of files.out.split('\n')) {
    if (!row.startsWith('n') || !row.endsWith('/session.lock')) continue;
    const lock = row.slice(1),id = path.basename(path.dirname(lock));
    if (idPattern.test(id) && archiveFor(home,id) === path.join(path.dirname(lock),archive)) found.add(id);
  }
  return found.size === 1 ? [...found][0] : null;
}
