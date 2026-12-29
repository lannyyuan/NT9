// Agent Recall: where each command-line assistant was last used, and how repeated presses walk back through it.
// Only positions are kept: no conversation, window title, command line or full path.
// `mac` (server/places.mjs) reads and moves the real desktop; everything here is plain bookkeeping.
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const CLI_NAMES = ['claude', 'codex', 'pi', 'dsh-tui'];
export const PLACE_ID = /^[A-Za-z0-9_-]{8}$/;
export const ROUND_MS = 1600;
const KEEP = ['id', 'cli', 'session', 'project', 'key', 'tty', 'owned', 'socket', 'pane', 'client', 'term', 'window', 'space', 'visited'];
const MAX_EXITED = 12;
const no = (reason, detail) => ({ status: 'rejected', reason, ...(detail ? { detail } : {}) });

export class Recall extends EventEmitter {
  /** @param o {mac, file?, now?, settleMs?, verifyMs?} */
  constructor(o) {
    super();
    Object.assign(this, { now: Date.now, settleMs: 800, verifyMs: 250, ...o });
    this.places = []; this.here = null; this.round = null; this.want = null; this.busy = null; this.epoch = 0;
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (saved.v === 1) this.places = saved.places.filter(p => CLI_NAMES.includes(p.cli) && PLACE_ID.test(p.id) && Number.isFinite(p.visited)).map(p => ({ ...pick(p), live: false }));
    } catch { }
  }

  // ---- history ----

  save() {
    if (!this.file) return;
    const text = JSON.stringify({ v: 1, places: this.places.filter(p => p.visited > 0).map(pick) });
    if (text === this.saved) return;
    const tmp = `${this.file}.${process.pid}`;
    fs.writeFileSync(tmp, text, { mode: 0o600 }); fs.renameSync(tmp, this.file); this.saved = text;
  }
  /** Which remembered places still have their process. A failed scan changes nothing. */
  mark(insts) {
    if (!insts) return;
    const by = new Map(insts.map(i => [i.key, i]));
    for (const p of this.places) { p.inst = by.get(p.key) ?? null; p.live = !!p.inst; }
    const exited = this.places.filter(p => !p.live && p.session).sort(recent).slice(0, MAX_EXITED * CLI_NAMES.length);
    const perCli = Object.fromEntries(CLI_NAMES.map(c => [c, exited.filter(p => p.cli === c).slice(0, MAX_EXITED)]));
    this.places = this.places.filter(p => p.live || perCli[p.cli].includes(p));
  }
  /** Records a visit. Called only with a position whose focus was proven. */
  visit(f, who) {
    const { inst } = f;
    let p = this.places.find(x => x.key === inst.key);
    const past = who.session && this.places.find(x => x !== p && !x.live && x.cli === inst.cli && x.session === who.session);
    if (past) { if (p) this.places = this.places.filter(x => x !== past); else p = past; } // resumed: the same place, a new process
    if (!p) this.places.push(p = { id: crypto.randomBytes(6).toString('base64url') });
    const top = Math.max(0, ...this.places.map(x => x.visited ?? 0));
    if (this.here !== p.id || !p.visited) p.visited = Math.max(this.now(), top + 1);
    Object.assign(p, { cli: inst.cli, key: inst.key, session: who.session ?? null, project: who.project, tty: inst.tty, owned: !!inst.owned, socket: inst.tmux?.socket ?? null, pane: inst.tmux?.pane ?? null,
      client: f.client ?? null, term: f.term, window: f.window, space: f.space ?? null, desktop: f.desktop ?? null, live: true, inst, lost: null });
    this.here = p.id;
    return p;
  }
  /**
   * Looks at the front window once. Records it if it is certainly one assistant, otherwise leaves the history alone.
   * Returns {sig, key}: sig identifies the front window and pane, so a change by hand can be noticed.
   */
  async look(epoch = this.epoch) {
    const insts = await this.mac.scan();
    const unknown = (insts ?? []).filter(i => {
      const p = this.places.find(p => p.key === i.key);
      return !p || p.lost || (i.tmux && !i.tmux.clients?.some(c => c.key === p.client));
    });
    const found = unknown.length ? await this.mac.discover?.(unknown) : null;
    const f = insts ? await this.mac.locate(insts) : null;
    const who = f?.inst ? await this.mac.identify(f.inst) : null;
    const same = who ? await this.mac.still(f) : true;
    if (epoch !== this.epoch) return null; // something newer started meanwhile
    this.mark(insts);
    if (f?.inst && same) this.visit(f, who); else this.here = null;
    // Offer attached sibling panes without manufacturing visits or persisting them.
    if (insts) {
      for (const i of insts) {
        const loc = same && f?.verifiedTTY && f.inst && f.client && i.tmux?.clients?.some(c => c.key === f.client) ? f : found?.get(i.key);
        if (!loc || !i.fg || i === f?.inst) continue;
        const existing = this.places.find(p => p.key === i.key);
        if (existing) {
          Object.assign(existing, { client: loc.client, term: loc.term, window: loc.window, lost: null });
          continue;
        }
        this.places.push({ id: crypto.randomBytes(6).toString('base64url'), cli: i.cli, key: i.key, session: null,
          project: this.mac.project(i), tty: i.tty, owned: !!i.owned, socket: i.tmux?.socket ?? null, pane: i.tmux?.pane ?? null,
          client: loc.client, term: loc.term, window: loc.window, space: loc.space, desktop: loc.desktop, live: true, inst: i, visited: 0 });
      }
    }
    this.terminal = !!f?.terminal;
    this.unsure = !!(f?.terminal && !(f.inst && same));
    await this.locateWindows();
    this.save();
    return { sig: f && same ? f.sig : null, key: f?.inst && same ? f.inst.key : null };
  }
  /** Windows move between desktops without any visit. */
  async locateWindows() {
    const live = this.places.filter(p => p.live && p.window), seen = live.length ? await this.mac.windows(live.map(p => p.window)) : null;
    if (!seen) return;
    for (const p of live) { const w = seen[p.window]; if (w) { p.space = w.space ?? p.space; p.desktop = w.desktop ?? null; } p.lost = this.mac.reach(p, !!w); }
  }

  // ---- passive watching ----

  /** Something on the Mac may have changed. Waits until it settles, so windows merely passed through are not recorded. */
  poke(heartbeat = false) {
    // USB pings arrive every 750 ms, faster than the focus debounce interval.
    if (this.stopped || (heartbeat && this.settling)) return;
    clearTimeout(this.settling);
    this.settling = setTimeout(() => { this.settling = null; this.watch(); }, this.settleMs);
    this.settling.unref?.();
  }
  async watch() {
    if (this.disabled?.() || this.busy || this.want || this.watching || this.stopped) return;
    this.watching = true;
    try {
      const r = await this.look();
      if (r && this.round && !this.busy && r.sig !== this.round.sig) this.endRound(); // moved by hand
      if (r) this.changed();
    } catch (e) { this.emit('fault', e); } finally { this.watching = false; }
  }
  /** Starts watching. Events do most of the work; the slow check sees tmux pane changes while a terminal is in front. */
  start(every = 10_000) { this.mac.watch?.(); this.watch(); this.tick = setInterval(() => { if (this.terminal) this.watch(); }, every); this.tick.unref(); }
  stop() { this.stopped = true; clearTimeout(this.settling); clearTimeout(this.expiry); clearInterval(this.tick); this.interrupt(); }

  // ---- presses ----

  /** Places that can be switched to, most recent first, with the current one last. */
  order(cli) {
    const a = this.places.filter(p => p.cli === cli && p.live && !p.lost).sort(recent);
    return [...a.filter(p => p.id !== this.here), ...a.filter(p => p.id === this.here)].map(p => p.id);
  }
  get(id) { return this.places.find(p => p.id === id); }
  endRound() { this.round = null; clearTimeout(this.expiry); }
  /** Any other key: the walk is over and nothing may still be waiting to switch. */
  interrupt() {
    if (this.want) { this.want.resolve(no('superseded')); this.want = null; }
    if (this.round) { this.endRound(); this.changed(); }
  }

  next(cli, stage) { return this.intend({ kind: 'next', cli, at: this.now() }, stage); }
  go(id, stage) { return this.intend({ kind: 'go', id }, stage); }
  resume(id, stage) { return this.intend({ kind: 'resume', id }, stage); }
  launch(cli, stage) { return this.intend({ kind: 'launch', cli }, stage); }

  /** At most one switch runs and one waits. A newer press replaces the waiting one; presses of the same key add up. */
  intend(w, stage) {
    return new Promise((resolve, reject) => {
      const old = this.want;
      w.steps = old?.kind === 'next' && w.kind === 'next' && old.cli === w.cli ? old.steps + 1 : 1;
      if (old) { if (old.kind === 'next' && old.steps && w.steps === 1) this.endRound(); old.resolve(no('superseded')); }
      if (w.kind !== 'next') this.endRound();
      this.want = { ...w, stage, resolve, reject };
      if (!this.busy) this.work();
    });
  }
  async work() {
    while (this.want) {
      const w = this.want; this.want = null; this.busy = w; this.epoch++; clearTimeout(this.expiry);
      try {
        const r = w.kind === 'next' ? await this.step(w) : w.kind === 'go' ? await this.direct(w) : await this.open(w);
        w.resolve(r);
      } catch (e) { w.reject(e); }
    }
    this.busy = null; this.changed();
    if (this.round) { this.round.last = Math.max(this.round.last, this.now()); this.expiry = setTimeout(() => { this.endRound(); this.changed(); }, ROUND_MS); this.expiry.unref?.(); }
  }
  async step(w) {
    const seen = await this.look();
    let r = this.round;
    const goesOn = r && r.cli === w.cli && w.at - r.last <= ROUND_MS && seen?.sig === r.sig;
    if (!goesOn) { this.endRound(); r = this.round = { cli: w.cli, ids: this.order(w.cli), i: 0 }; }
    r.sig = seen?.sig; r.last = w.at;
    const usable = r.ids.filter(id => { const p = this.get(id); return p?.live && !p.lost; });
    if (!usable.length) { this.endRound(); return no('no_place'); }
    let id;
    for (let n = 0; n < w.steps; n++) { do { id = r.ids[r.i]; r.i = (r.i + 1) % r.ids.length; } while (!usable.includes(id)); }
    if (this.want) return no('superseded'); // only the last press counts
    this.changed();
    const out = await this.switchTo(this.get(id), w.stage, seen);
    if (this.round === r) r.sig = out.sig;
    return out.result;
  }
  async direct(w) {
    const seen = await this.look();
    const p = this.get(w.id);
    if (!p) return no('place_gone');
    if (!p.live) return no('place_exited');
    if (this.want) return no('superseded');
    return (await this.switchTo(p, w.stage, seen)).result;
  }
  async switchTo(p, stage, before) {
    const detail = { did: 'activated', place: p.id, project: p.project, desktop: p.desktop ?? null };
    if (this.here === p.id && before?.key === p.key) return { result: { status: 'confirmed', detail }, sig: before.sig };
    if (p.lost) return { result: no(p.lost), sig: this.round?.sig };
    const r = await this.mac.show(p, stage);
    if (r.status !== 'confirmed') return { result: { status: r.status, reason: r.reason }, sig: (await this.look())?.sig };
    // A raised window is not proof: the history changes only once this very assistant has the focus.
    let seen;
    for (let i = 0; i < 5; i++) { seen = await this.look(); if (seen?.key === p.key) return { result: { status: 'confirmed', detail: { ...detail, desktop: p.desktop ?? null } }, sig: seen.sig }; await new Promise(ok => setTimeout(ok, this.verifyMs)); }
    return { result: { status: 'timeout', reason: 'place_unverified', detail: { place: p.id } }, sig: seen?.sig };
  }
  /** Resume and new exist only as their own explicit actions; walking back never reaches them. */
  async open(w) {
    await this.look();
    let order = { cli: w.cli, do: 'launch' };
    if (w.kind === 'resume') {
      const p = this.get(w.id);
      if (!p) return no('place_gone');
      if (p.live) return no('place_running');
      if (this.places.some(x => x.live && x.cli === p.cli && x.session === p.session)) return no('session_busy');
      order = { cli: p.cli, do: 'resume', session: p.session };
    }
    if (this.want) return no('superseded');
    const r = await this.mac.open(order, w.stage);
    if (r.status !== 'rejected') await this.look();
    return r;
  }

  // ---- what the phone sees ----

  view() {
    const slim = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null)); // Bluetooth is slow
    const show = p => slim({ id: p.id, name: p.project, desktop: p.desktop ?? null, pane: p.pane ?? null, session: p.session?.slice(-6) ?? null, tty: p.tty?.replace(/^tty/, '') ?? null, live: p.live, reason: p.live ? p.lost ?? null : null });
    const channel = cli => {
        const r = this.round?.cli === cli ? this.round : null, ids = r ? [...r.ids.slice(r.i), ...r.ids.slice(0, r.i)].filter(id => this.get(id)?.live && !this.get(id).lost) : this.order(cli);
        const mine = this.places.filter(p => p.cli === cli).sort((a, b) => b.live - a.live || recent(a, b));
        return { cli, queue: ids, places: mine.map(show),
          ...(r ? { pinned: r.ids.slice(1,3), step: r.i || r.ids.length, total: r.ids.length } : {}) };
    };
    // Keep older three-column clients functional throughout a rolling upgrade.
    return { here: this.here, unsure: !!this.unsure, round: this.round?.cli ?? null,
      clis: CLI_NAMES.slice(0, 3).map(channel), dsh: channel('dsh-tui') };
  }
  changed() { const v = this.view(), s = JSON.stringify(v); if (s !== this.shown) { this.shown = s; this.emit('change', v); } }
}
const recent = (a, b) => b.visited - a.visited;
const pick = p => Object.fromEntries(KEEP.map(k => [k, p[k] ?? null]));
