// Builds and talks to the macOS helper over stdio.
import { spawn, execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { MAC_RUNTIME, ROOT } from './config.mjs';

export function buildHelper(dir, log = () => {}) {
  if (MAC_RUNTIME) return path.join(MAC_RUNTIME, 'nt9-helper');
  const src = path.join(ROOT, 'native', 'nt9-helper.swift');
  const hash = crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex').slice(0, 12);
  const out = path.join(dir, 'bin', `nt9-helper-${hash}`);
  if (fs.existsSync(out)) return out;
  log('首次启动，正在编译 Mac 辅助进程，约半分钟…');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = `${out}.${process.pid}`;
  execFileSync('/usr/bin/swiftc', ['-swift-version', '5', '-O', '-module-cache-path', path.join(dir, 'mc'), src, '-o', tmp], { stdio: ['ignore', 'ignore', 'pipe'] });
  fs.renameSync(tmp, out);
  return out;
}

export class Helper extends EventEmitter {
  constructor(bin, args = []) { super(); Object.assign(this, { bin, args, seq: 0, calls: new Map(), up: false, stopped: false, crashes: 0 }); }
  start() {
    const p = this.proc = spawn(this.bin, this.args, { stdio: ['pipe', 'pipe', 'ignore'] });
    p.stdin.on('error', () => {});
    p.on('error', () => this.gone(p));
    p.on('exit', () => this.gone(p));
    readline.createInterface({ input: p.stdout }).on('line', line => {
      let m; try { m = JSON.parse(line); } catch { return; }
      if (m.event) { if (m.event === 'up') { this.up = true; this.crashes = 0; } this.emit('event', m.event); return; }
      const c = this.calls.get(m.id);
      if (!c) return;
      if (m.final) { clearTimeout(c.timer); this.calls.delete(m.id); c.resolve(m); } else c.onStage?.(m);
    });
    return this;
  }
  gone(p) {
    if (p !== this.proc) return;
    this.proc = null; this.up = false;
    for (const c of this.calls.values()) { clearTimeout(c.timer); c.resolve({ status: c.staged ? 'timeout' : 'rejected', reason: 'helper_down' }); }
    this.calls.clear();
    this.emit('event', 'down');
    if (!this.stopped && ++this.crashes <= 4) this.retry = setTimeout(() => this.start(), 500 * 2 ** this.crashes);
  }
  call(cmd, args = {}, onStage) {
    if (!this.up) return Promise.resolve({ status: 'rejected', reason: 'helper_down' });
    const id = ++this.seq;
    return new Promise(resolve => {
      const c = { resolve, staged: false, onStage: m => { c.staged = true; onStage?.(m); } };
      c.timer = setTimeout(() => { this.calls.delete(id); resolve({ status: 'timeout', reason: 'no_confirm' }); }, 8000);
      this.calls.set(id, c);
      this.proc.stdin.write(JSON.stringify({ id, cmd, ...args }) + '\n');
    });
  }
  /** Closing stdin makes the helper release any held key and exit. */
  stop() { this.stopped = true; clearTimeout(this.retry); this.proc?.stdin.end(); }
}
