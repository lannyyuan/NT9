import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, validate, loadConfig } from '../../server/config.mjs';
import { Devices, PAIR_TTL, authMessage } from '../../server/devices.mjs';
import { Actions, wellFormed } from '../../server/actions.mjs';
import { cleanEnv } from '../../server/cli.mjs';
import { readPrompt } from '../../server/tmux.mjs';
import { FakeHelper, APPS } from '../fake-helper.mjs';

const base = () => JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nt9-'));
const setup = (edit = () => {}) => { const c = base(); c.agents = structuredClone(APPS); c.agentView = 'slots'; edit(c); const h = new FakeHelper(); return { a: new Actions(c, h), h, c }; };

test('default config is valid; mistakes are named', () => {
  assert.deepEqual(validate(base()), []);
  const c = base(); c.phrases[0].text = 'a\nrm -rf'; c.dictate = { mode: 'startstop', hotkey: 'f5', stopHotkey: 'f5' }; c.agents[1].slot = 1; c.phraseApps = [{ bundleId: 'com.apple.Terminal', submit: 'return' }];
  assert.equal(validate(c).length, 4);
  const d = tmp(); fs.writeFileSync(path.join(d, 'config.json'), '{'); assert.throws(() => loadConfig(d), /无法读取/);
});

test('only exact whitelisted requests are well formed', () => {
  const r = x => wellFormed({ v: 1, type: 'req', id: 'a.1', t: 1, ...x });
  assert(r({action:'pad.move',dx:1,dy:-1,cursor:'arrow'}));
  assert(!r({action:'pad.move',dx:1,dy:-1,cursor:'bad'}));
  assert(!r({action:'pad.tap',cursor:'ring',x:42}));
  assert(!r({action:'lock',cursor:'arrow'}));
  assert(r({ action: 'agent.select', slot: 1 })); assert(r({ action: 'dictate', phase: 'press' })); assert(r({ action: 'pad.move', dx: 1, dy: -2 }));
  for (const bad of [{ action: 'shell' }, { action: 'agent.select' }, { action: 'agent.select', slot: 10 }, { action: 'agent.select', slot: '1' }, { action: 'magic.trigger', slot: 5, text: 'rm' }, { action: 'del.char', slot: 1 }, { action: 'pad.move', dx: 1e9, dy: 0 }, { action: 'dictate', phase: 'x' }, { action: 'constructor' }]) assert(!r(bad), JSON.stringify(bad));
});

test('pairing code: single use, expires, burns after five wrong guesses', () => {
  let now = 0; const d = new Devices(tmp(), () => now);
  let c = d.newCode(); assert.match(c, /^[A-HJ-NP-Z2-9]{8}$/); assert(d.useCode(c)); assert(!d.useCode(c));
  c = d.newCode(); now += PAIR_TTL + 1; assert(!d.useCode(c));
  c = d.newCode(); for (let i = 0; i < 5; i++) assert(!d.useCode('WRONG')); assert(!d.useCode(c));
});

test('device signature is bound to origin, nonce and device; only the public key is stored', () => {
  const dir = tmp(), d = new Devices(dir), k = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const dev = d.add(k.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), 'x');
  const sig = crypto.sign('sha256', Buffer.from(authMessage('http://a', 'n', dev.id)), { key: k.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64');
  assert(d.verify(dev.id, sig, 'http://a', 'n')); assert(!d.verify(dev.id, sig, 'http://b', 'n')); assert(!d.verify(dev.id, sig, 'http://a', 'm')); assert(!d.verify('nope', sig, 'http://a', 'n'));
  assert(!fs.readFileSync(path.join(dir, 'devices.json'), 'utf8').includes('PRIVATE')); assert.equal(fs.statSync(path.join(dir, 'devices.json')).mode & 0o77, 0);
  assert.deepEqual(new Devices(dir).revoke('all'), [dev.id]); assert(!new Devices(dir).verify(dev.id, sig, 'http://a', 'n'));
});

test('command-line assistants: fixed programs and arguments only', () => {
  const ok = base(); assert.deepEqual(validate(ok), []);
  assert.deepEqual(ok.agents.map(a => `${a.cli} ${a.do}`), ['activate', 'launch', 'resume'].flatMap(d => ['claude', 'codex', 'pi'].map(c => `${c} ${d}`)));
  assert(!JSON.stringify(ok).includes('com.openai.codex'), 'Codex no longer means the ChatGPT app');
  for (const bad of [{ cli: 'bash' }, { do: 'exec' }, { args: ['--dangerously-skip-permissions'] }, { bin: '/bin/sh' }, { env: {} }, { session: '--last' }, { session: 'ABC' }, { do: 'launch', cwd: 'relative' }, { do: 'launch', cwd: undefined }]) {
    const c = base(); Object.assign(c.agents[0], bad); assert(validate(c).length, JSON.stringify(bad));
  }
  const c = base(); c.cliTerminal = 'com.evil.app'; assert(validate(c).length);
  assert(!wellFormed({ v: 1, type: 'req', id: 'a.1', t: 0, action: 'agent.select', slot: 1, session: 'x' }), 'the phone cannot name a session');
});
test('an assistant does not inherit the marks of the one that started NT9', () => {
  const e = cleanEnv({ PATH: '/bin', CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'x', CLAUDE_PID: '1', CLAUDE_CONFIG_DIR: '/c', CODEX_HOME: '/h', CODEX_THREAD_ID: 't', TMUX: 'x', NT9_HOME: 'y', ANTHROPIC_API_KEY: 'k' });
  assert.deepEqual(e, { PATH: '/bin', CLAUDE_CONFIG_DIR: '/c', CODEX_HOME: '/h', ANTHROPIC_API_KEY: 'k' });
  assert.equal(cleanEnv({ CLAUDE_CODE_USE_BEDROCK: '1' }).CLAUDE_CODE_USE_BEDROCK, '1', 'the owner\'s own settings stay');
});
test('unbound slots and missing setup have no side effect', async () => {
  const { a, h } = setup();
  assert.equal((await a.run({ action: 'agent.select', slot: 9 })).reason, 'unbound');
  assert.equal((await a.run({ action: 'dictate', phase: 'press' })).reason, 'dictate_unset');
  assert.deepEqual(h.effects(), []);
});
test('agents are never launched unless configured; apps may be', async () => {
  const { a, h } = setup();
  await a.run({ action: 'agent.select', slot: 1 }); await a.run({ action: 'magic.trigger', slot: 1 });
  assert.deepEqual(h.effects().map(e => e.launch), [false, true]);
  h.running = false; assert.equal((await a.state()).agents[0].reason, 'not_running');
});
test('state greys what the host cannot do and never invents a current desktop', async () => {
  const { a, h } = setup(); h.current = null;
  const s = await a.state();
  assert.equal(s.workspace.current, null); assert.equal(s.workspace.direct[6], false); assert.equal(s.dictate.on, null); assert.equal(s.dictate.reason, 'dictate_unset');
});
test('C1 phrases never submit, even with legacy autoSubmit', async () => {
  const { a, h, c } = setup(c => { c.phraseApps = [{ bundleId: 'com.example.chat', submit: 'return' }]; });
  await a.run({ action: 'magic.trigger', slot: 6 }); assert.equal(h.effects()[0].submit, undefined); assert.equal(h.effects()[0].text, '继续');
  c.autoSubmit = false; await a.run({ action: 'magic.trigger', slot: 6 }); assert.equal(h.effects()[1].submit, undefined);
  h.reply.phrase = { status: 'rejected', reason: 'has_draft' }; assert.deepEqual((await a.run({ action: 'magic.trigger', slot: 6 })).detail, { preview: '继续' });
  h.front = 'com.apple.Terminal'; const n = h.effects().length; assert.equal((await a.run({ action: 'magic.trigger', slot: 6 })).reason, 'terminal'); assert.equal(h.effects().length, n);
});

const talk = async (mode, phases) => { const { a, h } = setup(c => { c.dictate = { mode, hotkey: 'f5', stopHotkey: 'f6' }; }); const out = []; for (const p of phases) out.push(p === 'LOST' ? await a.linkLost() : await a.run({ action: 'dictate', phase: p })); return { sent: h.effects().map(e => e.key + (e.phase ? ':' + e.phase : '')), out, a }; };
test('dictation: separate start and stop shortcuts', async () => {
  assert.deepEqual((await talk('startstop', ['press', 'release'])).sent, ['f5']);
  assert.deepEqual((await talk('startstop', ['press', 'release', 'press', 'release'])).sent, ['f5', 'f6']);
  assert.deepEqual((await talk('startstop', ['press', 'release_held'])).sent, ['f5', 'f6']);
  assert.deepEqual((await talk('startstop', ['press', 'release', 'press', 'release_held'])).sent, ['f5', 'f6'], 'a long stop press does not flip twice');
  assert.deepEqual((await talk('startstop', ['press', 'LOST', 'release_held', 'cancel'])).sent, ['f5', 'f6'], 'link loss ends the hold exactly once');
  assert.deepEqual((await talk('startstop', ['press', 'release', 'LOST'])).sent, ['f5'], 'latched dictation survives a reconnect');
});
test('dictation: toggle-only shortcut is sent once and hold is refused with a reason', async () => {
  const r = await talk('toggle', ['press', 'release_held', 'LOST']); assert.deepEqual(r.sent, ['f5']); assert.equal(r.out[1].detail.note, 'hold_unavailable');
});
test('dictation: hold shortcut is always released', async () => {
  for (const end of ['release', 'release_held', 'cancel', 'LOST']) assert.deepEqual((await talk('hold', ['press', end])).sent, ['f5:down', 'f5:up']);
});

test('Claude Code prompt is read only when it is plainly an idle input box', () => {
  const r = '─'.repeat(40), box = (t, below = '  ? for shortcuts') => `old output\n${r}\n❯\u00a0${t}\n${r}\n${below}\n\n`;
  assert.equal(readPrompt(box('')), ''); assert.equal(readPrompt(box('draft')), 'draft');
  assert.equal(readPrompt(`Do you want to proceed?\n❯ 1. Yes\n  2. No\n`), null);
  assert.equal(readPrompt(`${r}\n❯ 1. Yes\n  2. No\n${r}`), null);
  assert.equal(readPrompt('$ '), null); assert.equal(readPrompt('> \n'), null); assert.equal(readPrompt(''), null);
});
const tmuxCase = async (over = {}) => {
  const { h, c } = setup(c => { c.agents = [{ slot: 1, name: 'CC', kind: 'tmux', target: 'w:1.0', command: ['claude'], terminal: 'com.apple.Terminal', phrase: 'claude-code' }]; });
  h.front = 'com.apple.Terminal'; const sent = []; let box = 'box' in over ? over.box : '';
  const api = { readPrompt: s => s, screenOf: async () => box, checkPane: async () => over.pane ?? { pane: { id: '%1', active: true, inMode: false } }, tmux: async a => { sent.push(a.slice(3).join(' ')); if (a.includes('-l')) box = over.garble ?? a.at(-1); if (a.includes('Enter')) box = ''; } };
  return { r: await new Actions(c, h, api).run({ action: 'magic.trigger', slot: 6 }), sent };
};
test('tmux phrase: verified pane only, no Enter', async () => {
  let x = await tmuxCase(); assert.equal(x.r.status, 'confirmed'); assert.deepEqual(x.sent, ['-l -- 继续']);
  x = await tmuxCase({ box: 'draft' }); assert.equal(x.r.reason, 'has_draft'); assert.deepEqual(x.sent, []);
  x = await tmuxCase({ box: null }); assert.equal(x.r.reason, 'prompt_unclear'); assert.deepEqual(x.sent, []);
  x = await tmuxCase({ pane: { reason: 'tmux_changed' } }); assert.equal(x.r.reason, 'terminal'); assert.deepEqual(x.sent, []);
  x = await tmuxCase({ garble: 'x继续' }); assert.equal(x.r.reason, 'insert_unverified'); assert(!x.sent.includes('Enter'));
});

test('desktop targets are fixed and separate from interactive DSH', () => {
  for (const cli of ['claude','codex','pi','dsh-tui']) assert(wellFormed({ action:'desktop.open', cli }));
  for (const cli of ['constructor','com.apple.Terminal']) assert(!wellFormed({ action:'desktop.open', cli }));
  assert(!wellFormed({ action:'desktop.open', cli:'claude', args:['x'] }));
  assert(wellFormed({ action:'recall.next', cli:'dsh-tui' }));
  assert(wellFormed({ action:'recall.new', cli:'dsh-tui' }));
});

test('desktop targets require verified windows and never accept unbound Pi', async () => {
  const calls = [];
  const helper = {call: async (cmd,args) => {
    calls.push(cmd);
    if (cmd==='desktopInventory') return {status:'ok',detail:{apps:{'com.openai.codex':{running:true,windows:[{id:40,active:false,desktop:3}]}}}};
    return {status:'confirmed'};
  }};
  const a = new Actions(JSON.parse(fs.readFileSync(DEFAULT_CONFIG)),helper);
  assert.equal((await a.run({action:'desktop.open',cli:'pi'})).reason,'desktop_unset');
  assert.deepEqual(calls,[]);
  const r = await a.run({action:'desktop.open',cli:'codex'});
  assert.equal(r.status,'timeout'); assert.equal(r.reason,'window_unverified');
  assert(calls.includes('raise'));
});

test('desktop card targets only a current window in the named app',async()=>{
 const m={action:'desktop.open',cli:'codex',window:42};
 assert(wellFormed(m));
 for(const window of [0,-1,1.5,'42',null])assert(!wellFormed({...m,window}));
 const calls=[];let active=41;
 const helper={call:async(cmd,args)=>{
   if(cmd==='desktopInventory')return {detail:{apps:{'com.openai.codex':{running:true,windows:[41,42].map(id=>({id,desktop:id-40,active:id===active}))}}}};
   calls.push(cmd);active=args.window;return {status:'confirmed'};
 }};
 const a=new Actions(JSON.parse(fs.readFileSync(DEFAULT_CONFIG)),helper);
 assert.equal((await a.desktopStatus()).codex.windows.length,2);
 assert.equal((await a.run({...m,window:77})).reason,'window_missing');
 assert.equal((await a.run(m)).status,'confirmed');assert.equal(active,42);assert.deepEqual(calls,['raise']);
});

test('Doubao dual: only the configured pair is accepted and disconnect releases once',async()=>{
  const d={mode:'dual',hotkey:'rightalt+space',holdHotkey:'rightcmd'};
  assert.deepEqual(validate({...base(),dictate:d}),[]);
  assert(validate({...base(),dictate:{...d,holdHotkey:'rightctrl'}}).length);
  const {a,h}=setup(c=>{c.dictate=d});
  await a.dictate('press');assert.equal((await a.dictate('toggle')).status,'rejected');
  await a.linkLost();await a.dictate('cancel');
  assert.deepEqual(h.effects().map(e=>[e.key,e.phase]),[['rightcmd','down'],['rightcmd','up']]);
});

test('C1 has two apps, six phrases and retires the old lock slot',async()=>{
 const {a,h}=setup(),state=await a.state();
 assert.deepEqual(state.magic.map(x=>x.slot),[1,4,5,6,7,8,10,11]);
 for(const slot of [2,3,9])assert.equal((await a.run({action:'magic.trigger',slot})).reason,'unbound');
 assert.deepEqual(h.effects(),[]);
 for(const slot of [10,11]){assert(wellFormed({action:'magic.trigger',slot}));await a.run({action:'magic.trigger',slot})}
 assert.deepEqual(h.effects().map(x=>x.text),['收到','修复并跑测试，报告结果。']);
});

test('App decks accept named shortcuts only and resolve the target on the host',async()=>{
  const {a,c,h}=setup();
  for(const action of ['browser.back','browser.closeTab','editor.newline','editor.save']){
    assert(wellFormed({action}));assert(!wellFormed({action,key:'return'}));
    await a.run({action});assert.deepEqual(h.effects().at(-1).bundleIds,c.apps.find(x=>x.slot===(action.startsWith('editor.')?4:1)).bundleIds);
  }
  for(const action of ['editor.closeDoc','editor.newTab','browser.newline','browser.save'])assert(!wellFormed({action}));
});
