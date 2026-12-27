// A desktop made of plain data for the recall tests. Nothing real is read or moved.
export class FakeMac {
  constructor() { this.insts = []; this.front = null; this.log = []; this.opened = []; this.delay = 0; this.n = 0; this.spaces = {}; this.gone = new Set(); }
  add(cli, project, o = {}) {
    const n = ++this.n, i = { key: `${100 + n}:${n}`, cli, tty: `ttys${n}`, project, session: `${cli}-session-${n}`, window: 1000 + n, space: 10 + (o.desktop ?? 1), desktop: o.desktop ?? 1, ...o };
    if (o.pane) i.tmux = { socket: o.socket ?? '/s', pane: o.pane };
    this.insts.push(i); return i;
  }
  quit(i) { this.insts = this.insts.filter(x => x !== i); if (this.front === i) this.front = null; }
  async scan() { return this.down ? null : [...this.insts]; }
  async locate() {
    const i = this.front;
    if (!i || typeof i === 'string') return { sig: `other:${i}`, inst: null, terminal: i === 'unsure' };
    return { sig: `${i.window}|${i.key}`, inst: i, terminal: true, term: 'com.apple.Terminal', window: i.window, space: i.space, desktop: i.desktop, client: null };
  }
  async identify(i) { await this.pause?.(); return { session: i.session, project: i.project }; }
  async still() { return !this.moved; }
  async windows(ids) { return Object.fromEntries(this.insts.filter(i => ids.includes(i.window) && !this.gone.has(i.window)).map(i => [i.window, { space: i.space, desktop: i.desktop }])); }
  reach(p, seen) { return seen ? null : 'window_missing'; }
  async show(p, stage) {
    this.log.push(p.project); stage?.({ status: 'dispatched' });
    this.running = (this.running ?? 0) + 1; this.most = Math.max(this.most ?? 0, this.running);
    if (this.delay) await new Promise(r => setTimeout(r, this.delay)); if (this.gate) await this.gate;
    this.running--;
    if (this.refuse) return { status: 'rejected', reason: this.refuse };
    if (!this.stuck) this.front = this.insts.find(i => i.key === p.key);
    return { status: 'confirmed' };
  }
  async open(o) { this.opened.push(o); const i = this.add(o.cli, 'opened', o.session ? { session: o.session } : {}); this.front = i; return { status: 'confirmed', detail: { did: o.do === 'resume' ? 'resumed' : 'launched' } }; }
}
