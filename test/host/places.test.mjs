// The Mac adapter with stand-in programs in private tmux servers and the real helper's process table.
// The front window is simulated: the real desktop is neither read nor moved, and no existing tmux server is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, ensureStateDir } from '../../server/config.mjs';
import { Actions } from '../../server/actions.mjs';
import { Helper, buildHelper } from '../../server/helper.mjs';

const dir = fs.mkdtempSync(`${fs.realpathSync('/tmp')}/${process.env.TMPDIR?.includes('claude') ? 'claude-502/' : ''}n4`), at = (...p) => path.join(dir, ...p), sleep = ms => new Promise(r => setTimeout(r, ms));
for (const d of ['bin', 'Alpha/.git', 'Alpha/src', 'Beta', 'claude/sessions', 'codex', 'pi']) fs.mkdirSync(at(d), { recursive: true });
fs.writeFileSync(at('stub.c'), '#include <unistd.h>\nint main(){for(;;)sleep(60);}'); execFileSync('/usr/bin/cc', ['-o', at('stub'), at('stub.c')]);
for (const c of ['claude', 'codex', 'pi']) fs.copyFileSync(at('stub'), at('bin', c));
const env = { ...process.env, TMUX_TMPDIR: dir, CLAUDE_CONFIG_DIR: at('claude'), CODEX_HOME: at('codex'), PI_CODING_AGENT_DIR: at('pi') }; delete env.TMUX; delete env.CLAUDECODE;
const tm = (s, ...a) => execFileSync('tmux', ['-L', s, '-f', '/dev/null', ...a], { env, encoding: 'utf8' }).trim();

const real = new Helper(buildHelper(process.env.NT9_BUILD ?? ensureStateDir()), ['--dry-run']); await new Promise(r => { real.on('event', e => e === 'up' && r()); real.start(); });
const TERM = 'com.apple.Terminal', desk = { front: { bundleId: TERM, pid: 0 }, window: 500, title: '', folder: null, moves: [], exists: [500] };
const helper = { log: [], on() { }, async call(cmd, a = {}) {
  this.log.push(cmd);
  if (cmd === 'procs') return real.call(cmd, a);
  if (cmd === 'front') return { status: 'ok', detail: desk.front };
  if (cmd === 'focused') return { status: 'ok', detail: { ...desk.front, window: desk.window, space: 587, desktop: 2, hits: (await real.call('match', { title: desk.title, folder: desk.folder, cands: a.cands })).detail.hits } };
  if (cmd === 'windows') return { status: 'ok', detail: { windows: Object.fromEntries(a.ids.filter(i => desk.exists.includes(i)).map(i => [i, { space: 587, desktop: 2 }])) } };
  if (cmd === 'raise') { desk.moves.push(a); desk.window = a.window; return desk.dry ? { status: 'rejected', reason: 'dry_run' } : { status: 'confirmed' }; }
  return { status: 'rejected', reason: 'dry_run' };
} };
const config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')), rig = (o = {}) => new Actions(config, helper, undefined, { env, dir, socket: 'none' }, { verifyMs: 20, ...o });
test.after(() => { real.stop(); for (const s of ['in', 'out']) try { tm(s, 'kill-server'); } catch { } });

tm('in', 'new-session', '-d', '-s', 'work', '-x', '80', '-y', '20', '-c', at('Alpha/src'), at('bin/claude')); tm('in', 'set', '-g', 'focus-events', 'on');
tm('in', 'split-window', '-t', 'work', '-c', at('Beta'), at('bin/claude')); tm('in', 'new-window', '-t', 'work', '-c', at('Beta'), at('bin/codex'));
tm('out', 'new-session', '-d', '-s', 'o', `tmux -L in attach -t work`); await sleep(800);
desk.front.pid = Number(tm('out', 'display-message', '-p', '#{pid}'));
const panes = tm('in', 'list-panes', '-s', '-t', 'work', '-F', '#{pane_id} #{pane_pid} #{window_index}').split('\n').map(l => l.split(' '));
fs.writeFileSync(at('claude/sessions', `${panes[0][1]}.json`), JSON.stringify({ sessionId: 'aaaaaaaa-1111-4111-8111-111111111111' }));
const mine = async a => (await a.recall.mac.scan()).filter(i => panes.some(p => Number(p[1]) === i.pid));

test('finds assistants NT9 did not start, with pane, folder and terminal, and asks no other tmux server', async () => {
  const a = rig(), l = await mine(a); assert.deepEqual(l.map(i => [i.cli, i.tmux?.pane, path.basename(i.folder)]).sort(), [['claude', panes[0][0], 'src'], ['claude', panes[1][0], 'Beta'], ['codex', panes[2][0], 'Beta']].sort());
  assert(l.every(i => !i.owned && i.fg)); assert([...a.recall.mac.sockets.values()].every(s => s === null || s.startsWith(dir)));
});
test('the tmux focus flag counts only after it was seen off; until then the place is unsure', async () => {
  const a = rig(), focus = async on => { tm('out', 'send-keys', '-t', 'o', '-H', '1b', '5b', on ? '49' : '4f'); await sleep(200); };
  tm('in', 'select-window', '-t', 'work:0'); tm('in', 'select-pane', '-t', panes[0][0]);
  await a.recall.watch(); assert.equal(a.recall.places.length, 0); assert.equal(a.recall.view().unsure, true);
  await focus(false); await a.recall.watch(); await focus(true); await a.recall.watch();
  const [p] = a.recall.places; assert.deepEqual([p.cli, p.project, p.pane, p.window, p.space, p.session?.slice(0, 8)], ['claude', 'Alpha', panes[0][0], 500, 587, 'aaaaaaaa'], 'a folder inside a repository shows the repository');
});
test('two panes of one window are two places; a press selects the other pane in the same window', async () => {
  tm('in', 'set', '-g', 'set-titles', 'on'); desk.title = 'work:0:'; const name = () => tm('in', 'display-message', '-p', '-t', 'work', '#{session_name}:#{window_index}:#{window_name} - "x"');
  const a = rig(), look = async (w, p) => { tm('in', 'select-window', '-t', `work:${w}`); tm('in', 'select-pane', '-t', p); await sleep(100); desk.title = name(); await a.recall.watch(); };
  await look(0, panes[1][0]); await look(1, panes[2][0]); await look(0, panes[0][0]);
  assert.deepEqual(a.recall.places.map(p => [p.cli, p.project]).sort(), [['claude', 'Alpha'], ['claude', 'Beta'], ['codex', 'Beta']]);
  const show = a.recall.mac.show.bind(a.recall.mac); a.recall.mac.show = async (...x) => { const r = await show(...x); await sleep(100); desk.title = name(); return r; };
  const r = await a.recall.next('claude'); assert.deepEqual([r.status, r.detail.project], ['confirmed', 'Beta']); assert.equal(tm('in', 'display-message', '-p', '-t', 'work', '#{pane_id}'), panes[1][0]);
  const c = await a.recall.next('codex'); assert.equal(c.status, 'confirmed'); assert.equal(tm('in', 'display-message', '-p', '-t', 'work', '#{pane_id}'), panes[2][0]); assert(desk.moves.every(m => m.window === 500 && m.bundleId === TERM));
  desk.dry = true; const before = tm('in', 'display-message', '-p', '-t', 'work', '#{pane_id}'); assert.equal((await a.recall.next('claude')).reason, 'dry_run'); assert.equal(tm('in', 'display-message', '-p', '-t', 'work', '#{pane_id}'), before, 'dry run changes no pane'); desk.dry = false;
  tm('in', 'detach-client', '-s', 'work'); await sleep(200); await a.recall.watch(); assert.equal(a.recall.view().clis[0].places[0].reason, 'tmux_detached'); assert.equal((await a.recall.next('claude')).reason, 'no_place');
  tm('in', 'kill-pane', '-t', panes[1][0]); await sleep(200); await a.recall.watch(); assert(!a.recall.places.some(p => p.project === 'Beta' && p.cli === 'claude'), 'exited without a saved session: nothing to resume');
});
test('window evidence: title marks, terminal name, folder with program name; never a guess', async () => {
  const cands = [{ k: 'a', ttys: ['ttys012'], titles: ['NT9 Claude Code ab12cd'], name: 'claude', folder: '/w/x' }, { k: 'b', ttys: ['ttys01'], titles: [], name: 'pi', folder: '/w/x' }];
  const hits = async (title, folder) => (await real.call('match', { title, folder, cands })).detail.hits;
  assert.deepEqual(await hits('NT9 Claude Code ab12cd', '/q'), { title: ['a'], tty: [], folder: [] }); assert.deepEqual((await hits('zsh ttys012 80x24', '/q')).tty, ['a']);
  assert.deepEqual((await hits('x — claude — 80×24', '/w/x')).folder, ['a']); assert.deepEqual((await hits('x — pip — 80×24', '/w/x')).folder, []); assert.deepEqual((await hits('x — zsh', '/w/x')).folder, []);
});
test('one-shot runs and helpers of an assistant are not places', async () => {
  const run = (...x) => tm('in', 'new-session', '-d', '-P', '-F', '#{pane_pid}', at('bin/claude'), ...x); const batch = Number(run('-p', 'secret words')), plain = Number(run('--model', 'x')); await sleep(300);
  const all = await rig().recall.mac.scan(); assert(!all.some(i => i.pid === batch)); assert(all.some(i => i.pid === plain)); assert(!JSON.stringify(all).includes('secret'), 'arguments stay inside the helper');
});

test('Terminal-only clients never cause an iTerm inventory on a key press', async () => {
  const mac = rig().recall.mac;
  let calls = [];
  mac.helper = { call: async (_,args) => { calls.push(args.bundleId); return {detail:{devices:{'/dev/ttys100':700}}}; } };
  const client = {key:'t',client_tty:'/dev/ttys100',parents:[{name:'Terminal'}]};
  const inst = {key:'a',fg:true,tmux:{clients:[client]}};
  assert.equal((await mac.discover([inst])).get("a").window,700);
  assert.deepEqual(calls,['com.apple.Terminal']);
  client.parents = [{name:'iTermServer-3.7'}];
  assert.equal((await mac.discover([inst])).get('a').window,700);
  assert.deepEqual(calls,['com.apple.Terminal','com.googlecode.iterm2']);
});
