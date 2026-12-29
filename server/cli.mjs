import { activeDsh, archiveFor, sessionFolder } from './dsh-session.mjs';
// Command-line assistants: start one, bring one to the front, or resume one exact session.
// Every program and argument comes from the table below. Nothing from the phone reaches a command line.
// Each assistant is the direct child of its own tmux session on a private socket, so the pane's pid is
// the assistant itself and tmux stays the only record of what is running.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, stateDir } from './config.mjs';

export const CLIS = {
  'dsh-tui': { title: 'DSH TUI', launch: () => [], resume: id => ['--resume', id], proc: ['node', 'dsh-tui'], late: true },
  claude: { title: 'Claude Code', launch: id => ['--session-id', id], resume: id => ['--resume', id], proc: ['claude'] },
  // Without the shared background server, so the process in the pane owns the session.
  codex: { title: 'Codex CLI', launch: () => ['--no-daemon'], resume: id => ['resume', '--no-daemon', id], proc: ['codex'], late: true },
  // The file path avoids Pi's question about sessions from another folder.
  pi: { title: 'Pi CLI', launch: id => ['--session-id', id], resume: (_, file) => ['--session', file], proc: ['pi', 'node'] },
};
export const SESSION_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exec = (file, args, env, timeout = 4000) => new Promise(ok => execFile(file, args, { env, timeout, maxBuffer: 4e6 }, (e, out) => ok({ ok: !e, out: out ?? '' })));
const no = (reason, detail) => ({ status: 'rejected', reason, ...(detail ? { detail } : {}) });
export const expand = p => p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : p;

/** An assistant must not believe it runs inside whatever started NT9. */
export function cleanEnv(env) {
  const nested = 'CLAUDECODE' in env;
  return Object.fromEntries(Object.entries(env).filter(([k]) => !/^(TMUX(_PANE)?$|AI_AGENT$|NT9_)/.test(k) && !(nested && /^CLAUDE(CODE$|_(?!CONFIG_DIR$))/.test(k)) && !/^CODEX_(?!HOME$)/.test(k)));
}
function walk(dir, depth, want) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of list) if (e.isFile() && want(e.name)) return path.join(dir, e.name);
  if (depth > 0) for (const e of list.reverse()) if (e.isDirectory()) { const f = walk(path.join(dir, e.name), depth - 1, want); if (f) return f; }
  return null;
}
/** The folder a saved session belongs to. Only that one value is taken from the file. */
function folderOf(file) {
  const fd = fs.openSync(file, 'r'), b = Buffer.alloc(262144);
  const text = b.toString('utf8', 0, fs.readSync(fd, b, 0, b.length, 0)); fs.closeSync(fd);
  const m = /"cwd":("(?:[^"\\]|\\.)*")/.exec(text);
  return m ? JSON.parse(m[1]) : null;
}

export class Cli {
  /** @param o {helper, socket?, env?, dir?} — socket, env and dir are for isolated tests; the config cannot set them. */
  constructor(o) {
    this.helper = o.helper; this.socket = o.socket ?? 'nt9-agents'; this.env = cleanEnv(o.env ?? process.env); this.dir = o.dir ?? stateDir();
    this.home = { claude: this.env.CLAUDE_CONFIG_DIR ?? expand('~/.claude'), codex: this.env.CODEX_HOME ?? expand('~/.codex'), pi: this.env.PI_CODING_AGENT_DIR ?? expand('~/.pi/agent') };
    const profile = path.join(this.dir, 'dsh-home');
    this.home.dsh = this.env.NT9_DSH_HOME || (fs.existsSync(path.join(profile,'profiles','dsh-tui')) ? profile : this.env.DSH_HOME || expand('~/.dsh'));
    this.lastLaunch = {}; this.chain = Promise.resolve();
  }
  tmux(...args) { return exec(this.which('tmux') ?? 'tmux', ['-u', '-L', this.socket, '-f', path.join(ROOT, 'config', 'agents.tmux.conf'), ...args], this.env); }
  which(name) {
    for (const d of [...(this.env.PATH ?? '').split(':'), expand('~/.local/bin'), '/opt/homebrew/bin', '/usr/local/bin']) {
      if (!d.startsWith('/')) continue;
      const f = path.join(d, name); try { fs.accessSync(f, fs.constants.X_OK); if (fs.statSync(f).isFile()) return f; } catch { }
    }
    return null;
  }

  // ---- what is running ----

  /** Live assistants started by NT9, most recently shown first. */
  async list() {
    const F = ['#{@nt9_cli}', '#{session_name}', '#{pane_id}', '#{pane_pid}', '#{pane_dead}', '#{@nt9_session}', '#{@nt9_used}', '#{session_attached}', '#{pane_current_path}'];
    const { out } = await this.tmux('list-panes', '-a', '-F', F.join('\t'));
    const all = out.split('\n').map(l => l.split('\t')).filter(x => CLIS[x[0]] && x[4] === '0')
      .map(([cli, name, pane, pid, , session, used, attached, cwd]) => ({ cli, name, pane, pid: Number(pid), session: session || null, used: Number(used), attached: attached !== '0', cwd }));
    const live = await Promise.all(all.map(async x => { const [yes, session] = await Promise.all([this.isProgram(x), this.sessionOf(x)]); return yes && { ...x, session }; }));
    return live.filter(Boolean).sort((a, b) => b.used - a.used);
  }
  async isProgram(x) { const { out } = await exec('/bin/ps', ['-o', 'comm=', '-p', String(x.pid)], this.env); return CLIS[x.cli].proc.includes(path.basename(out.trim().split(' ')[0])); }
  /**
   * The session a process really has open now: the user may have changed it inside the assistant.
   * Without evidence yet (Codex opens its file seconds after starting) the session it was started with counts,
   * so a second tap cannot start a copy. `strict` accepts evidence only.
   */
  async sessionOf(x, strict = false) {
    if (x.cli === 'dsh-tui') return activeDsh(this.home.dsh,x.pid,(file,args)=>exec(file,args,this.env));
    const assumed = strict ? null : x.session;
    if (x.cli === 'claude') { try { return JSON.parse(fs.readFileSync(path.join(this.home.claude, 'sessions', `${x.pid}.json`), 'utf8')).sessionId ?? assumed; } catch { return assumed; } }
    if (x.cli === 'codex') { const { out } = await exec('/usr/sbin/lsof', ['-nPw', '-p', String(x.pid), '-Fn'], this.env); return /\/rollout-[^\n]*-([0-9a-f-]{36})\.jsonl/.exec(out)?.[1] ?? assumed; }
    return x.session; // Pi leaves no trace of a later /new or /resume
  }
  saved(cli, id) {
    if (cli === 'dsh-tui') return archiveFor(this.home.dsh,id);
    if (cli === 'claude') return walk(path.join(this.home.claude, 'projects'), 1, n => n === `${id}.jsonl`);
    if (cli === 'codex') return walk(path.join(this.home.codex, 'sessions'), 3, n => n.startsWith('rollout-') && n.endsWith(`-${id}.jsonl`));
    return walk(path.join(this.home.pi, 'sessions'), 1, n => n.endsWith(`_${id}.jsonl`));
  }
  /** Is this session open somewhere NT9 did not start it? Doubt counts as yes, so no second copy is ever started. */
  async openElsewhere(cli, id, file, folder, mine) {
    const known = new Set(mine.map(x => x.pid));
    if (cli === 'dsh-tui') {
      const lock = path.join(path.dirname(file),'session.lock');
      if (fs.existsSync(lock)) {
        const held = await exec('/usr/sbin/lsof', ['-nPw','-t','--',lock],this.env);
        if (held.out.trim()) return 'session_busy';
      }
    }
    if (cli === 'claude') {
      const dir = path.join(this.home.claude, 'sessions');
      for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
        const pid = Number(/^(\d+)\.json$/.exec(f)?.[1]); if (!pid || known.has(pid)) continue;
        try { if (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).sessionId !== id) continue; process.kill(pid, 0); return 'session_busy'; } catch (e) { if (e.code === 'EPERM') return 'session_busy'; }
      }
    }
    if (cli === 'codex') {
      const { out } = await exec('/usr/sbin/lsof', ['-nPw', '-a', '-c', 'codex', '-t', '--', file], this.env);
      if (out.split('\n').some(p => p && !known.has(Number(p)))) return 'session_busy';
      try { if (fs.readFileSync(path.join(this.home.codex, 'app-server-daemon', 'loaded-threads.json'), 'utf8').includes(id)) return 'session_busy'; } catch { }
    }
    // tmux can retain its first child's entire argv long after the child has exited.
    // Match the kernel process name before inspecting arguments, never an embedded path.
    const ps = await exec('/bin/ps', ['-ww','-axo','pid=,ucomm=,args='],this.env);
    if (!ps.ok) return 'session_unsure';
    const rows = ps.out.split('\n').map(l=>/^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(l)).filter(Boolean)
      .map(m=>[Number(m[1]),m[3],m[2]]).filter(([p])=>!known.has(p)&&p!==process.pid);
    if (rows.some(([,args,exe])=>CLIS[cli].proc.includes(exe) && args.includes(id))) return 'session_busy';
    if (cli === 'pi') { // Pi hides its arguments: any other Pi in the same folder might have it open
      const pids = rows.filter(([, a]) => /^(\S*\/)?pi( |$)/.test(a) || /^\S*node\s+pi( |$)/.test(a)).map(([p]) => p);
      if (pids.length) { const r = await exec('/usr/sbin/lsof', ['-nPw', '-a', '-d', 'cwd', '-p', pids.join(','), '-Fn'], this.env); if (r.out.split('\n').includes(`n${folder}`)) return 'session_unsure'; }
    }
    return null;
  }

  // ---- what the phone may see ----

  async state(slots) {
    const live = await this.list();
    return slots.map(a => {
      const bin = this.which(a.cli), mine = this.pick(a, live), base = { cli: a.cli, do: a.do, live: !!mine };
      const cwd = mine?.cwd ?? (a.cwd ? expand(a.cwd) : ''), id = mine?.session ?? a.session ?? null;
      const reason = !bin ? 'cli_missing' : !this.which('tmux') ? 'no_tmux' : a.do === 'activate' ? (mine ? null : 'cli_none')
        : a.do === 'launch' ? (fs.existsSync(expand(a.cwd)) ? null : 'cwd_missing') : !a.session ? 'session_unset' : mine || this.saved(a.cli, a.session) ? null : 'session_missing';
      return { ...base, folder: a.do === 'launch' ? path.basename(expand(a.cwd)) : path.basename(cwd), session: a.do === 'launch' ? null : id?.slice(-8) ?? null, reason };
    });
  }
  pick(a, live) { return a.do === 'launch' ? undefined : live.find(x => x.cli === a.cli && (!a.session || x.session === a.session)); }
  async signature() { return (await this.tmux('list-panes', '-a', '-F', '#{pane_pid}#{pane_dead}')).out; }

  // ---- actions, one at a time ----

  run(a, terminal, stage) { const r = this.chain.then(() => this.act(a, terminal, stage)); this.chain = r.catch(() => { }); return r; }
  async act(a, terminal, stage) {
    const bin = this.which(a.cli), c = CLIS[a.cli];
    if (a.do === 'resume' && !c?.resume) return no('session_unset');
    if (!bin) return no('cli_missing');
    if (!this.which('tmux')) return no('no_tmux');
    const live = await this.list(), mine = this.pick(a, live);
    let args, cwd, id;
    if (a.do === 'activate' && !mine) return no('cli_none');
    if (a.do === 'launch') {
      cwd = expand(a.cwd); if (!fs.existsSync(cwd)) return no('cwd_missing');
      if (Date.now() - (this.lastLaunch[a.cli] ?? 0) < 4000) return no('rate_limited'); // a double tap must not open two
      id = c.late ? null : crypto.randomUUID(); args = c.launch(id);
    }
    if (a.do === 'resume' && !mine) {
      if (!a.session) return no('session_unset');
      const file = this.saved(a.cli, a.session); if (!file) return no('session_missing');
      cwd = a.cli === 'dsh-tui' ? await sessionFolder(file,a.session) : folderOf(file); if (!cwd || !fs.existsSync(cwd)) return no('cwd_missing');
      const other = await this.openElsewhere(a.cli, a.session, file, cwd, live); if (other) return no(other);
      id = a.session; args = c.resume(id, file);
    }
    const gate = await this.helper.call('gate', { bundleIds: [terminal] });
    if (gate.status !== 'ok') return gate;
    const x = mine ?? await this.start(a.cli, bin, args, cwd, id);
    if (a.do === 'launch') this.lastLaunch[a.cli] = Date.now();
    if (!x) return no('cli_exited');
    stage?.({ status: 'dispatched' });
    const shown = await this.show(x, terminal);
    // The window is up; now wait for the assistant's own proof of which session it opened.
    const wait = mine || !id ? 0 : a.do === 'resume' ? 14000 : 8000; let session = await this.sessionOf(x, !mine);
    for (const end = Date.now() + wait; wait && session !== id && Date.now() < end; session = await this.sessionOf(x, true)) await sleep(300);
    const detail = { cli: a.cli, did: mine ? 'activated' : a.do === 'launch' ? 'launched' : 'resumed', pid: x.pid, pane: x.pane, session: session?.slice(-8) ?? null };
    if (shown.status !== 'confirmed') return { ...shown, detail };
    if (a.do === 'resume' && session !== a.session) return { status: 'timeout', reason: 'session_unverified', detail };
    return { status: 'confirmed', detail };
  }
  async start(cli, bin, args, cwd, id) {
    const name = `${cli}-${crypto.randomBytes(3).toString('hex')}`;
    const r = await this.tmux('new-session', '-d', '-P', '-F', '#{pane_id}\t#{pane_pid}', '-s', name, '-x', '120', '-y', '36', '-c', cwd, ...(cli === 'dsh-tui' ? ['-e', 'DSH_HOME='+this.home.dsh] : []), '--', bin, ...args);
    if (!r.ok) return null;
    const [pane, pid] = r.out.trim().split('\t'), x = { cli, name, pane, pid: Number(pid), session: id, cwd, attached: false };
    // The title names one session only, so exactly one window can match it.
    for (const [k, v] of [['@nt9_cli', cli], ['@nt9_session', id ?? ''], ['@nt9_used', String(Date.now())], ['set-titles-string', this.title(x)]]) await this.tmux('set-option', '-t', `=${name}:`, k, v);
    // A bad session or a broken install ends within moments. Anything still alive is shown, never left hidden.
    for (const end = Date.now() + 1500; Date.now() < end;) {
      await sleep(150);
      if (!(await this.tmux('display-message', '-p', '-t', pane, '#{pane_dead}')).out.startsWith('0')) return null;
    }
    return x;
  }
  title(x) { return `NT9 ${CLIS[x.cli].title} ${x.name.split('-').at(-1)}`; }
  /** Puts the terminal window that shows this session in front, opening one only if none is attached. */
  async show(x, terminal) {
    const attached = async () => (await this.tmux('list-clients', '-t', `=${x.name}`, '-F', '#{client_pid}')).out.trim() !== '';
    if (!await attached()) {
      const dir = path.join(this.dir, 'run'), file = path.join(dir, `${x.name}.command`), q = s => `'${s.replaceAll("'", `'\\''`)}'`;
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, `#!/bin/sh\nunset TMUX\nexec ${q(this.which('tmux'))} -L ${q(this.socket)} attach-session -t ${q(`=${x.name}`)}\n`, { mode: 0o700 });
      const r = await this.helper.call('openIn', { bundleId: terminal, file });
      if (r.status !== 'ok') return r;
      for (let i = 0; i < 60 && !await attached(); i++) await sleep(100);
      fs.rmSync(file, { force: true });
      if (!await attached()) return { status: 'timeout', reason: 'terminal_failed' };
    }
    const r = await this.helper.call('window', { bundleId: terminal, window: this.title(x) });
    if (r.status === 'confirmed') await this.tmux('set-option', '-t', `=${x.name}:`, '@nt9_used', String(Date.now()));
    return r;
  }
}
