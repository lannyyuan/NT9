// Isolated stand-in for the macOS helper. Test use only; never shipped to the phone page.
import { EventEmitter } from 'node:events';
/** Desktop apps instead of command-line assistants, for tests about the protocol. */
export const APPS = [{ slot: 1, name: 'Claude', icon: 'claude', kind: 'app', bundleId: 'com.example.claude' }, { slot: 2, name: 'Codex', icon: 'code', kind: 'app', bundleId: 'com.example.codex' }];
export class FakeHelper extends EventEmitter {
  constructor() { super(); this.log = []; this.front = 'com.example.chat'; this.current = 3; this.delay = 0; this.reply = {}; this.running = true; }
  effects() { return this.log.filter(c => !['caps', 'resolve', 'front', 'guard', 'gate', 'recheck', 'procs', 'focused', 'windows', 'watch', 'desktopInventory'].includes(c.cmd)); }
  async call(cmd, args = {}, stage) {
    this.log.push({ cmd, ...args });
    if (cmd === 'desktopInventory') return {status:'ok',detail:{apps:Object.fromEntries(args.bundles.map(b=>[b,{running:true, windows:this.front===b?[{id:70,desktop:1,active:true}]:[]}]))}};
    if (cmd === 'app' && args.bundleIds) this.front=args.bundleIds[0];
    if (cmd === 'caps') return { status: 'ok', detail: { ax: true, post: true, locked: false, workspace: { count: this.count ?? 6, current: this.current, direct: this.direct ?? [1, 1, 1, 1, 1, 1, 0, 0, 0].map(Boolean), step: true } } };
    if (cmd === 'resolve') return { status: 'ok', detail: { items: args.items.map(([b]) => ({ bundleId: b, name: b.split('.').at(-1), running: this.running })) } };
    if (cmd === 'procs') return { status: 'ok', detail: { procs: [] } };
    if (cmd === 'windows') return { status: 'ok', detail: { windows: {} } };
    if (cmd === 'front') return { status: 'ok', detail: { bundleId: this.front } };
    if (cmd === 'guard' || cmd === 'recheck' || cmd === 'watch') return { status: 'ok' };
    if (this.delay) await new Promise(r => setTimeout(r, this.delay));
    if (this.reply[cmd]) return this.reply[cmd];
    stage?.({ status: 'dispatched' });
    if(cmd==='back'&&this.previous!=null){[this.current,this.previous]=[this.previous,this.current];this.emit('event','space')}
    if (cmd === 'goto') { this.previous=this.current;this.current = args.n; this.emit('event', 'space'); }
    return { status: ['hotkey', 'move', 'tap', 'paste'].includes(cmd) ? 'dispatched' : 'confirmed', ...(cmd === 'del' ? { detail: { units: ['word', 'sentence', 'line', 'all'] } } : {}) };
  }
}
