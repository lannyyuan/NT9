// The Mac side of Agent Recall: which assistants run where, which one has the focus, and how to reach one again.
// Reads the process table, tmux metadata and window numbers. Never captures a screen and never types into a pane.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expand } from './cli.mjs';

/** Options that mean "answer once" or "run in the background": such a process is not a place to go back to. */
const BATCH = {
  'dsh-tui': ['run', '-p', 'cli', 'doctor', 'update', '--version', '--help'],
  claude: ['-p', '--print', '--bg', '--background', 'mcp', 'agents', 'doctor', 'update', 'install', 'auth', 'plugin', 'setup-token'],
  codex: ['exec', 'e', 'review', 'mcp', 'app-server', 'exec-server', 'login', 'logout', 'sandbox', 'debug', 'update', 'completion', 'cloud', 'doctor', 'features'],
  pi: ['-p', '--print', '--mode', '--export', '--list-models', 'install', 'remove', 'uninstall', 'update', 'list', 'config', 'auth', 'mcp'],
};
const ITERM = 'com.googlecode.iterm2';
const no = reason => ({ status: 'rejected', reason });
const PANES = ['pane_id', 'pane_tty', 'session_name', 'window_index', 'pane_active', 'window_active', '@nt9_cli', '@nt9_session', 'window_name'];
const CLIENTS = ['client_tty', 'client_pid', 'session_name', 'client_flags', 'focus-events', 'set-titles', 'set-titles-string'];

/** The repository a folder belongs to, by name only. */
export function projectName(folder) {
  if (!folder) return '?';
  const home = os.homedir(); if (folder === home) return '~';
  for (let d = folder; d !== path.dirname(d) && d !== home; d = path.dirname(d)) if (fs.existsSync(path.join(d, '.git'))) return path.basename(d);
  return path.basename(folder) || '/';
}

export class MacPlaces {
  /** @param o {helper, cli, config: () => config} */
  constructor(o) { Object.assign(this, o); this.sockets = new Map(); this.heard = new Set(); }
  get terminals() { return this.config().terminals; }
  tm(socket, ...args) { return new Promise(ok => execFile(this.cli.which('tmux') ?? 'tmux', ['-u', '-S', socket, ...args], { env: this.cli.env, timeout: 1500 }, (e, out) => ok(e ? null : out))); }
  rows(text, fields) { return (text ?? '').split('\n').filter(Boolean).map(l => { const v = l.split('\t'); return Object.fromEntries(fields.map((f, i) => [f, v[i] ?? ''])); }); }

  /** The socket of a running tmux server. Asks only when an assistant runs under a server not seen before. */
  async socketOf(server, paths) {
    if (!this.sockets.has(server)) {
      const dir = path.join(this.cli.env.TMUX_TMPDIR || '/tmp', `tmux-${process.getuid()}`);
      // Ignore stale sockets from terminated test servers on the normal path.
      for (const line of paths.split('\n')) {
        if (!line.startsWith('n/')) continue;
        const s = path.join(dir, path.basename(line.slice(1)));
        if (![s, '/private' + s].includes(line.slice(1))) continue;
        if (Number(await this.tm(s, 'display-message', '-p', '#{pid}')) === server) { this.sockets.set(server, s); return s; }
      }
      let names = []; try { names = fs.readdirSync(dir); } catch { }
      for (const n of names) { const s = path.join(dir, n); if ([...this.sockets.values()].includes(s)) continue; const pid = Number((await this.tm(s, 'display-message', '-p', '#{pid}'))?.trim()); if (pid) this.sockets.set(pid, s); }
      if (!this.sockets.has(server)) this.sockets.set(server, null);
    }
    return this.sockets.get(server);
  }

  /** Every interactive assistant on a terminal, with its tmux pane if it has one. Null when the Mac cannot be read. */
  async scan() {
    const r = await this.helper.call('procs', { batch: BATCH }), procs = r.detail?.procs;
    if (!Array.isArray(procs)) return null;
    const pids = new Map(procs.map(p => [p.pid, p]));
    // An assistant started by another one on the same terminal is its tool, not a place of its own.
    const insts = procs.filter(p => !p.parents.some(q => pids.get(q.pid)?.tty === p.tty)).map(p => ({ ...p, key: `${p.pid}:${p.start}`, server: p.parents.find(q => q.name === 'tmux')?.pid ?? null, tmux: null }));
    for (const [pid] of this.sockets) if (!insts.some(i => i.server === pid)) this.sockets.delete(pid);
    const servers = [...new Set(insts.map(i => i.server).filter(Boolean))];
    const missing = servers.filter(pid => !this.sockets.has(pid));
    const paths = !missing.length ? '' : await new Promise(ok => execFile('/usr/sbin/lsof',
      ['-nP', '-a', '-p', missing.join(','), '-U', '-Fn'], { timeout: 1500 }, (_, out) => ok(out || '')));
    for (const server of missing) await this.socketOf(server, paths);
    await Promise.all(servers.map(async server => {
      const socket = this.sockets.get(server); if (!socket) return;
      const list = f => f.map(x => `#{${x}}`).join('\t');
      const [a, b] = await Promise.all([this.tm(socket, 'list-panes', '-a', '-F', list(PANES)), this.tm(socket, 'list-clients', '-F', list(CLIENTS))]);
      const panes = this.rows(a, PANES), clients = this.rows(b, CLIENTS);
      const owners = clients.length ? (await this.helper.call('procs', { pids: clients.map(c => Number(c.client_pid)) })).detail?.procs ?? [] : [];
      for (const c of clients) {
        c.parents = owners.find(o => o.pid === Number(c.client_pid))?.parents ?? []; c.key = `${server}:${c.client_tty}:${c.client_pid}`; c.focused = c.client_flags.split(',').includes('focused');
        // tmux calls a client focused until the terminal says otherwise, so the flag counts only after it has been off once.
        if (c['focus-events'] === '1' && !c.focused) this.heard.add(c.key);
      }
      for (const i of insts.filter(x => x.server === server)) {
        const mine = panes.filter(p => p.pane_tty === `/dev/${i.tty}`), p = mine.find(q => clients.some(c => c.session_name === q.session_name)) ?? mine[0]; if (!p) continue;
        i.tmux = { socket, pane: p.pane_id, session: p.session_name, index: p.window_index, name: p.window_name, visible: p.pane_active === '1' && p.window_active === '1', clients: clients.filter(c => c.session_name === p.session_name) };
        if (p['@nt9_cli'] === i.cli && path.basename(socket) === this.cli.socket) { i.owned = true; i.name = p.session_name; i.known = p['@nt9_session'] || null; }
      }
    }));
    return insts;
  }

  /** The one assistant in the focused window, or none. Several possible answers count as none. */
  async locate(insts) {
    const front = (await this.helper.call('front')).detail; if (!front) return null;
    if (!this.terminals.includes(front.bundleId)) return { sig: `app:${front.pid}`, inst: null, terminal: false };
    const inApp = parents => parents.some(p => p.pid === front.pid || (front.bundleId === ITERM && p.name.startsWith('iTermServer')));
    const cands = [];
    for (const i of insts) {
      if (!i.fg) continue; // suspended with Ctrl-Z
      if (!i.server) { if (inApp(i.parents)) cands.push({ i, k: i.key, ttys: [i.tty], titles: [], name: i.cli, folder: i.folder }); continue; }
      if (!i.tmux?.visible) continue;
      for (const c of i.tmux.clients.filter(c => inApp(c.parents))) {
        const std = c['set-titles'] === '1' && c['set-titles-string'].startsWith('#S:#I:#W - ');
        cands.push({ i, c, k: `${i.key}@${c.client_tty}`, ttys: [path.basename(c.client_tty)], titles: i.owned ? [this.cli.title(i)] : std ? [`${i.tmux.session}:${i.tmux.index}:${i.tmux.name} - `] : [] });
      }
    }
    const r = (await this.helper.call('focused', { tty: true, cands: cands.map(({ k, ttys, titles, name, folder }) => ({ k, ttys, titles, ...(folder ? { name, folder } : {}) })) })).detail;
    if (!r || r.pid !== front.pid || !r.window) return { sig: null, inst: null, terminal: true };
    const flagged = [...new Set(insts.flatMap(i => i.tmux?.clients ?? []))].filter(c => c.focused && this.heard.has(c.key) && inApp(c.parents)).map(c => c.key);
    const ways = r.terminalTTY ? [cands.filter(x => x.ttys.includes(path.basename(r.terminalTTY))).map(x => x.k)] : [r.hits.title, r.hits.tty, new Set(flagged).size === 1 ? cands.filter(x => x.c?.key === flagged[0]).map(x => x.k) : [], r.hits.folder];
    const found = new Set(ways.filter(w => w.length === 1).map(w => w[0])); // two kinds of evidence must not disagree
    const hit = found.size === 1 ? cands.find(x => found.has(x.k)) : null;
    return { verifiedTTY: !!r.terminalTTY, sig: `${r.pid}:${r.window}:${r.space}:${hit?.k ?? '?'}`, inst: hit?.i ?? null, terminal: true, term: front.bundleId, pid: r.pid, window: r.window, space: r.space, desktop: r.desktop, client: hit?.c?.key ?? null };
  }
  async still(f) { const r = (await this.helper.call('focused', { cands: [] })).detail; return !!r && r.pid === f.pid && r.window === f.window; }
  async discover(insts) {

    const found = new Map();
    for (const term of [ITERM, 'com.apple.Terminal']) {
      if (!this.terminals.includes(term)) continue;
      const belongs = parents => parents.some(p => term === ITERM ? p.name.startsWith('iTermServer') || p.name === 'iTerm2' : p.name === 'Terminal');
      const rows = insts.filter(i => i.fg).flatMap(i => {
        if (!i.server && !i.tmux) return belongs(i.parents ?? []) ? [{i, tty:'/dev/' + i.tty, client:null}] : [];
        return (i.tmux?.clients ?? []).filter(c => belongs(c.parents)).map(c => ({i, tty:c.client_tty, client:c.key}));
      });
      if (!rows.length) continue;
      const devices = (await this.helper.call('itermWindows', {bundleId:term})).detail?.devices ?? {};
      for (const {i,tty,client} of rows) {
        if (!devices[tty] || rows.filter(x => x.i === i && devices[x.tty]).length !== 1) continue;
        found.set(i.key, {term, window:devices[tty], client});
      }
    }
    return found;
  }
  project(i) { return projectName(i.folder); }
  async identify(i) { return { session: await this.cli.sessionOf({ cli: i.cli, pid: i.pid, session: i.known ?? null }), project: projectName(i.folder) }; }
  async windows(ids) { return (await this.helper.call('windows', { ids })).detail?.windows ?? null; }
  /** Why a running place cannot be switched to, or null. */
  reach(p, windowExists) {
    const i = p.inst;
    if (i.owned) return null; // NT9 can always open a window for its own sessions
    if (i.server && !i.tmux?.clients.length) return 'tmux_detached';
    if (i.server && !i.tmux.clients.some(c => c.key === p.client)) return 'place_moved';
    return windowExists ? null : 'window_missing';
  }

  async show(p, stage) {
    const i = p.inst, terminal = this.config().cliTerminal;
    if (i.owned) {
      const gate = await this.helper.call('gate', { bundleIds: [terminal] }); if (gate.status !== 'ok') return gate;
      stage?.({ status: 'dispatched' }); return this.cli.show({ cli: i.cli, name: i.name }, terminal);
    }
    const r = await this.helper.call('raise', { bundleId: p.term, window: p.window }, stage);
    if (r.status !== 'confirmed' || !i.tmux) return r;
    if (p.term === ITERM || (p.term === 'com.apple.Terminal' && i.tmux.clients.some(c=>c.parents.some(p=>p.name==='Terminal')))) {
      const client = i.tmux.clients.find(c => c.key === p.client);
      const now = (await this.helper.call('focused', { tty: true, cands: [] })).detail;
      if (!client || now?.window !== p.window || now.terminalTTY !== client.client_tty) return no('place_moved');
    }
    // Only inside the session that window already shows; no client is moved to another session.
    const at = `=${i.tmux.session}:${i.tmux.index}`;
    if (await this.tm(i.tmux.socket, 'select-window', '-t', at, ';', 'select-pane', '-t', i.tmux.pane) === null) return no('tmux_missing');
    return r;
  }
  open(o, stage) {
    const c = this.config(), cwd = c.agents.find(a => a.kind === 'cli' && a.cli === o.cli && a.do === 'launch')?.cwd ?? '~/work';
    return this.cli.run({ ...o, cwd: expand(cwd) }, c.cliTerminal, stage);
  }
  watch() { return this.helper.call('watch', { bundleIds: this.terminals }); }
}
