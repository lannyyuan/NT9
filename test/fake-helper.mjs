// Isolated stand-in for the macOS helper. Test use only; never shipped to the phone page.
import { EventEmitter } from 'node:events';
export class FakeHelper extends EventEmitter {
  constructor() { super(); this.log = []; this.front = 'com.example.chat'; this.current = 3; this.delay = 0; this.reply = {}; this.running = true; }
  effects() { return this.log.filter(c => !['caps', 'resolve', 'front', 'guard'].includes(c.cmd)); }
  async call(cmd, args = {}, stage) {
    this.log.push({ cmd, ...args });
    if (cmd === 'caps') return { status: 'ok', detail: { ax: true, post: true, locked: false, workspace: { count: 6, current: this.current, direct: this.direct ?? [1, 1, 1, 1, 1, 1, 0, 0, 0].map(Boolean), step: true } } };
    if (cmd === 'resolve') return { status: 'ok', detail: { items: args.items.map(([b]) => ({ bundleId: b, name: b.split('.').at(-1), running: this.running })) } };
    if (cmd === 'front') return { status: 'ok', detail: { bundleId: this.front } };
    if (cmd === 'guard') return { status: 'ok' };
    if (this.delay) await new Promise(r => setTimeout(r, this.delay));
    if (this.reply[cmd]) return this.reply[cmd];
    stage?.({ status: 'dispatched' });
    if (cmd === 'goto') { this.current = args.n; this.emit('event', 'space'); }
    return { status: ['hotkey', 'move', 'tap', 'paste'].includes(cmd) ? 'dispatched' : 'confirmed', ...(cmd === 'del' ? { detail: { units: ['word', 'sentence', 'line', 'all'] } } : {}) };
  }
}
