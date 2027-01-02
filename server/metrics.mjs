// Local trial log: action, count, result, delay. Never content, names or phrases.
import fs from 'node:fs';
import path from 'node:path';

export class Metrics {
  constructor(dir) { this.file = path.join(dir, 'metrics.jsonl'); }
  write(o) { fs.appendFile(this.file, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n', { mode: 0o600 }, () => {}); }
  action(action, slot, status, reason, ms) { this.write({ action, ...(slot ? { slot } : {}), status, ...(reason ? { reason } : {}), hostMs: ms }); }
  latency(action, ms) { if (/^[a-z.]{1,20}$/.test(action) && ms >= 0 && ms < 60_000) this.write({ rtt: action, ms: Math.round(ms) }); }
}
const pct = (a, p) => a[Math.min(a.length - 1, Math.ceil(a.length * p) - 1)];
export function report(dir) {
  const file = path.join(dir, 'metrics.jsonl');
  if (!fs.existsSync(file)) return '还没有记录。';
  const days = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    let m; try { m = JSON.parse(line); } catch { continue; }
    if (!m.action && !m.rtt) continue; // Diagnostic samples are not additional gestures.
    const day = new Date(m.at).toLocaleDateString('sv');
    const d = days.get(day) ?? days.set(day, { act: {}, bad: {}, rtt: [], n: 0 }).get(day);
    if (m.rtt) { d.rtt.push(m.ms); continue; }
    const k = m.action + (m.slot ? `#${m.slot}` : ''); d.n++; d.act[k] = (d.act[k] ?? 0) + 1;
    if (m.status === 'rejected' || m.status === 'timeout') { const r = `${m.status}:${m.reason}`; d.bad[r] = (d.bad[r] ?? 0) + 1; }
  }
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ×${v}`).join('，') || '无';
  return [...days].map(([day, d]) => { const r = d.rtt.sort((a, b) => a - b); return `${day}\n  操作 ${d.n} 次：${top(d.act)}\n  拒绝与超时：${top(d.bad)}\n  按键到派发回执：${r.length ? `${r.length} 个样本，P50 ${pct(r, .5)} ms，P95 ${pct(r, .95)} ms，最大 ${r.at(-1)} ms` : '无样本'}`; }).join('\n');
}
