// Supervised: starts, switches and resumes the three real assistants in blank sessions of its own.
// Private service, private tmux socket, throwaway folders. Codex and Pi get test profiles whose only model
// address is a closed local port, so no model can be reached. Claude Code only receives local slash commands.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadConfig } from '../../server/config.mjs';
import { cleanEnv } from '../../server/cli.mjs';
import { Probe, busy, closeWindows, rememberKeys, service, sleep, tempHome, touched } from './live.mjs';

const only = process.argv.slice(2), WHICH = ['claude', 'codex', 'pi'].filter(c => !only.length || only.includes(c));
const home = tempHome(), probe = new Probe(home), start = await probe.read(), why = busy(start);
if (why.length) { console.log('BLOCKED:', why.join(', ')); process.exit(2); }

const base = path.join(ROOT, 'test', 'artifacts', 'tmp', path.basename(home)), dir = c => path.join(base, c);
for (const c of ['claude', 'codex', 'pi', 'codex-home', 'pi-home']) fs.mkdirSync(dir(c), { recursive: true });
execFileSync('git', ['init', '-q', dir('codex')]);
fs.writeFileSync(path.join(dir('codex-home'), 'config.toml'), `model = "nt9-test"\nmodel_provider = "nt9test"\ncheck_for_update_on_startup = false\n[model_providers.nt9test]\nname = "NT9 test (closed)"\nbase_url = "http://127.0.0.1:9/v1"\nwire_api = "responses"\n[projects."${dir('codex')}"]\ntrust_level = "trusted"\n`);
fs.writeFileSync(path.join(dir('pi-home'), 'models.json'), JSON.stringify({ providers: { nt9test: { baseUrl: 'http://127.0.0.1:9/v1', api: 'openai-completions', apiKey: 'none', models: [{ id: 'closed' }] } } }));
fs.writeFileSync(path.join(dir('pi-home'), 'settings.json'), JSON.stringify({ retry: { enabled: false }, quietStartup: true, defaultProvider: 'nt9test', defaultModel: 'closed' }));

const socket = `nt9r3-${process.pid}`, env = { ...cleanEnv(process.env), CODEX_HOME: dir('codex-home'), PI_CODING_AGENT_DIR: dir('pi-home'), PI_OFFLINE: '1' };
const tm = (sock, ...a) => { try { return execFileSync('tmux', ['-L', sock, ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const order = ['claude', 'codex', 'pi'], slot = (c, d) => order.indexOf(c) + 1 + { activate: 0, launch: 3, resume: 6 }[d];
const config = loadConfig(home);
config.agents = ['activate', 'launch', 'resume'].flatMap(d => order.map(c => ({ slot: slot(c, d), name: c, icon: c, kind: 'cli', cli: c, do: d, cwd: dir(c), session: null })));
const s = await service(home, config, { socket, env, dir: home }), phone = s.phone;

let ok = 0, bad = 0, keys = 0; const opened = new Set(), win = {}, first = {}, id = {};
const check = (name, pass, note = '') => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); return pass; };
const guard = async () => { const n = await probe.read(); if (touched(start, n, keys) || n.locked) throw new Error('person active: stopped'); return n; };
/** One tap on the phone. */
const tap = async (c, d) => { await guard(); const t = performance.now(), r = await phone.next2(phone.req('agent.select', { slot: slot(c, d) })); r.ms = Math.round(performance.now() - t); return r; };
phone.next2 = i => phone.next(m => m.type === 'ack' && m.id === i && m.final, 40000);
const ps = pid => { try { return execFileSync('/bin/ps', ['-o', 'pid=,ppid=,comm=', '-p', String(pid)], { encoding: 'utf8' }).trim().replace(/\s+/g, ' '); } catch { return ''; } };
/** Evidence read apart from the service: tmux, the process table and the window server. */
async function evidence(r) {
  const [pane, pid, dead, clients] = tm(socket, 'display-message', '-p', '-t', r.detail.pane, '#{pane_id}\t#{pane_pid}\t#{pane_dead}\t#{session_attached}').split('\t'), n = await probe.read();
  return { pane, pid: Number(pid), alive: dead === '0', clients: Number(clients), proc: ps(pid), front: n.front, top: n.windows[0]?.id, topPid: n.windows[0]?.pid, frontPid: n.frontPid };
}
const note = e => { if (e.front === config.cliTerminal && e.topPid === e.frontPid && !start.windows.some(w => w.id === e.top)) opened.add(e.top); return e; };
const inFront = e => e.front === config.cliTerminal && e.topPid === e.frontPid && e.clients === 1;
const screen = r => tm(socket, 'capture-pane', '-p', '-t', r.detail.pane);
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await f()) return true; return false; };
/** Types a local command, waits until it is visible, then sends Return. */
const type = async (r, text) => { tm(socket, 'send-keys', '-t', r.detail.pane, '-l', text); await until(() => screen(r).includes(text), 4000); await sleep(500); tm(socket, 'send-keys', '-t', r.detail.pane, 'Enter'); for (let i = 0; i < 2; i++) { await sleep(1200); tm(socket, 'send-keys', '-t', r.detail.pane, 'Enter'); } }; // a busy assistant may miss the first; on an empty prompt Return does nothing

try {
  console.log(`idle ${Math.round(Math.min(...Object.values(start.idle)))} s, front ${start.front}`);
  for (const c of WHICH) check(`${c} activate with nothing running`, (await tap(c, 'activate')).reason === 'cli_none');

  for (const c of WHICH) { // Launch
    const r = await tap(c, 'launch'), e = r.detail?.pane ? note(await evidence(r)) : {};
    first[c] = r; win[c] = e.top;
    check(`${c} launch`, r.status === 'confirmed' && r.detail.did === 'launched' && e.alive && e.pid === r.detail.pid && inFront(e), `${r.status} ${r.reason ?? ''} ${r.ms} ms, pane ${e.pane}, ps [${e.proc}], front ${e.front}, window ${e.top}`);
    check(`${c} double tap opens no second`, (await tap(c, 'launch')).reason === 'rate_limited');
    if (r.status !== 'confirmed') throw new Error(`${c} did not launch`);
  }
  check('each has its own window', new Set(Object.values(win)).size === WHICH.length, Object.values(win).join(' '));

  for (const c of WHICH) { // Activate: exact window, same process
    const r = await tap(c, 'activate'), e = await evidence(r);
    check(`${c} activate`, r.status === 'confirmed' && r.detail.pid === first[c].detail.pid && inFront(e) && e.top === win[c], `${r.ms} ms, pid ${r.detail?.pid}, window ${e.top}`);
  }
  // From another desktop. Only where a second ordinary desktop exists and can be reached.
  const w = s.ready.state.workspace, other = [2, 1].find(n => n !== w.current && w.direct[n - 1]);
  if (w.current && other) {
    await guard(); keys++; const g = await phone.do('ws.goto', { slot: other }); await sleep(600);
    const c = WHICH[0], r = await tap(c, 'activate'); await sleep(600); const e = await evidence(r), n = await probe.read();
    check(`${c} activate from desktop ${other}`, g.status === 'confirmed' && r.status === 'confirmed' && e.top === win[c] && n.current[0] === start.current[0], `${r.status} ${r.reason ?? ''} ${r.ms} ms, back on desktop ${n.spaces.indexOf(n.current[0]) + 1}`);
  }

  // Each assistant saves its own blank session through a local command. No model is reached.
  await Promise.all(WHICH.map(c => type(first[c], { claude: '/rename nt9-r3-test', codex: '/rename nt9-r3-test', pi: 'offline test' }[c])));
  for (const c of WHICH) {
    await until(async () => { const x = (await s.actions.cli.list()).find(y => y.cli === c); id[c] = x?.session; return id[c] && s.actions.cli.saved(c, id[c]); }, 25000);
    if (!check(`${c} saved a real session`, !!(id[c] && s.actions.cli.saved(c, id[c])), id[c] ?? screen(first[c]).split('\n').filter(l => l.trim()).slice(-8).join(' | '))) throw new Error('no session');
    config.agents.find(a => a.slot === slot(c, 'resume')).session = id[c];
  }
  for (const c of WHICH) { // Resume while alive: reuse
    const before = tm(socket, 'list-panes', '-a').split('\n').length, r = await tap(c, 'resume'), e = await evidence(r);
    check(`${c} resume while running reuses it`, r.status === 'confirmed' && r.detail.did === 'activated' && r.detail.pid === first[c].detail.pid && e.top === win[c] && tm(socket, 'list-panes', '-a').split('\n').length === before, `pid ${r.detail?.pid}, ${before} panes`);
  }
  for (const c of WHICH) await type(first[c], { claude: '/exit', codex: '/quit', pi: '/quit' }[c]);
  check('all ended by their own quit command', await until(() => WHICH.every(c => !ps(first[c].detail.pid))));

  // The same session, opened by something else: NT9 must not start a copy.
  const elsewhere = `${socket}-x`;
  for (const c of WHICH) { const file = s.actions.cli.saved(c, id[c]); tm(elsewhere, '-f', '/dev/null', 'new-session', '-d', '-s', c, '-c', dir(c), '--', s.actions.cli.which(c), ...{ claude: ['--resume', id[c]], codex: ['resume', '--no-daemon', id[c]], pi: ['--session', file] }[c]); }
  await sleep(6000);
  for (const c of WHICH) { const r = await tap(c, 'resume'); check(`${c} resume refused while open elsewhere`, r.reason === (c === 'pi' ? 'session_unsure' : 'session_busy') && !tm(socket, 'list-panes', '-a'), `${r.status} ${r.reason ?? ''}`); }
  const theirs = tm(elsewhere, 'list-panes', '-a', '-F', '#{pane_pid}').split('\n'); tm(elsewhere, 'kill-server');
  await until(() => theirs.every(p => !ps(p)), 15000);

  for (const c of WHICH) { // Resume after exit: new process, same session
    const r = await tap(c, 'resume'), e = r.detail?.pane ? note(await evidence(r)) : {}, real = (await s.actions.cli.list()).find(x => x.cli === c)?.session;
    check(`${c} resume`, r.status === 'confirmed' && r.detail.did === 'resumed' && r.detail.pid !== first[c].detail.pid && real === id[c] && e.alive && inFront(e), `${r.status} ${r.reason ?? ''} ${r.ms} ms, session ${real}, ps [${e.proc}], window ${e.top}`);
    if (r.status !== 'confirmed') continue;
    const again = await tap(c, 'resume'); check(`${c} resume again reuses it`, again.detail?.pid === r.detail.pid && again.detail.did === 'activated');
    console.log(`     screen: ${tm(socket, 'capture-pane', '-p', '-t', r.detail.pane).split('\n').filter(l => /nt9-r3-test|offline test/.test(l)).map(l => l.trim().slice(0, 90))[0] ?? '(name not visible)'}`);
  }
} catch (e) { bad++; console.log('STOPPED:', e.message.slice(0, 160)); } finally {
  tm(socket, 'kill-server'); tm(`${socket}-x`, 'kill-server'); await sleep(1200);
  if (opened.size) console.log(closeWindows(home, [...opened]));
  await sleep(400); const end = await probe.read();
  console.log(`end: desktop ${end.spaces.indexOf(end.current[0]) + 1} (was ${start.spaces.indexOf(start.current[0]) + 1}), front ${end.front}, mouse ${touched(start, end, 1e9) ? 'used' : 'untouched'}\nfiles: ${base}`);
  if (!touched(start, end, keys)) rememberKeys(end);
  await s.close(); probe.stop();
}
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
