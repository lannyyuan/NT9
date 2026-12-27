import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Recall, ROUND_MS } from '../../server/recall.mjs';
import { FakeMac } from '../fake-mac.mjs';

/** Visits happen in the order given, so the last one is where the person is now. */
async function rig(names = ['D', 'C', 'B', 'A'], cli = 'codex', opts = {}) {
  const mac = new FakeMac(); let t = 1e6;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nt9r-')), 'recall.json');
  const r = new Recall({ mac, file, now: () => t, verifyMs: 1, settleMs: 5, ...opts }), at = {};
  for (const n of names) { at[n] = mac.add(cli, n); await visit(at[n]); }
  async function visit(i) { mac.front = i; t += 5000; await r.watch(); }
  const name = id => r.get(id)?.project, names_ = c => r.order(c ?? cli).map(name);
  return { mac, r, at, visit, file, names: names_, pass: ms => { t += ms; }, press: (c = cli) => r.next(c), done: () => r.stop() };
}
const seen = x => x.detail?.project ?? x.reason;

test('the first press goes to the latest other place at once; presses within the window walk back and wrap', async () => {
  const x = await rig(); assert.deepEqual(x.names(), ['B', 'C', 'D', 'A']);
  const got = []; for (let i = 0; i < 9; i++) { got.push(seen(await x.press())); x.pass(1000); }
  assert.deepEqual(got, ['B', 'C', 'D', 'A', 'B', 'C', 'D', 'A', 'B'], 'never back and forth between the first two'); x.done();
});
test('1600 ms keeps the round, 1601 ms starts a new one from real visits', async () => {
  const x = await rig(); assert.equal(seen(await x.press()), 'B'); x.pass(ROUND_MS); assert.equal(seen(await x.press()), 'C');
  x.pass(ROUND_MS + 1); assert.equal(seen(await x.press()), 'B', 'C is current; B was visited just before'); assert.deepEqual(x.names(), ['C', 'A', 'D', 'B']); x.done();
});
test('a slow switch does not use up the window', async () => {
  const x = await rig(); let open; x.mac.gate = new Promise(r => { open = r; }); const a = x.press(); await tick(); x.pass(4000); open(); await a; x.mac.gate = null;
  x.pass(1500); assert.equal(seen(await x.press()), 'C'); x.done();
});
test('each assistant has its own history; pressing another ends the round', async () => {
  const x = await rig(); const p1 = x.mac.add('pi', 'P1'), p2 = x.mac.add('pi', 'P2'); await x.visit(p1); await x.visit(p2); await x.visit(x.at.A);
  assert.equal(seen(await x.press()), 'B'); assert.equal(seen(await x.press('pi')), 'P2'); assert.equal(seen(await x.press()), 'B', 'from another assistant its own latest place comes first');
  assert.equal(seen(await x.press('claude')), 'no_place'); x.done();
});
test('moving by hand ends the round, also inside the window and before any event arrives', async () => {
  const x = await rig(); assert.equal(seen(await x.press()), 'B'); x.mac.front = x.at.D; x.pass(300);
  assert.equal(seen(await x.press()), 'B', 'new round from D: B is the latest other place');
  x.mac.front = 'Finder'; x.pass(300); assert.equal(seen(await x.press()), 'B', 'from another app the latest place itself');
  await x.r.go(x.r.places.find(p => p.project === 'A').id); assert.equal(x.r.round, null, 'choosing a place ends it too');
  await x.press(); x.r.interrupt(); assert.equal(x.r.round, null); x.done();
});
test('while one switch runs only the last intent is kept, and every press still counts', async () => {
  const x = await rig(); let open; x.mac.gate = new Promise(r => { open = r; });
  const a = x.press(); await tick(); const b = x.press(), c = x.press(); open(); x.mac.gate = null;
  assert.deepEqual([seen(await a), seen(await b), seen(await c)], ['B', 'superseded', 'D']); assert.deepEqual(x.mac.log, ['B', 'D']); assert.equal(x.mac.most, 1);
  x.mac.gate = new Promise(r => { open = r; }); x.pass(9000); const d = x.press(); await tick(); const e = x.press(), f = x.r.go(x.r.places.find(p => p.project === 'C').id); open(); x.mac.gate = null;
  assert.equal(seen(await e), 'superseded'); assert.equal(seen(await f), 'C'); await d; assert.equal(x.mac.most, 1); x.done();
});
test('five presses in one burst land on the fifth place of the walk', async () => {
  const x = await rig(); const all = await Promise.all([1, 2, 3, 4, 5].map(() => x.press()));
  assert.equal(seen(all.at(-1)), 'B', 'B C D A B'); assert(all.slice(0, -1).every(r => r.reason === 'superseded')); assert(x.mac.log.length <= 1); x.done();
});
test('the order is frozen during a round; new places wait, exited ones are skipped', async () => {
  const x = await rig(); assert.equal(seen(await x.press()), 'B'); x.mac.add('codex', 'NEW'); x.mac.quit(x.at.C); assert.equal(seen(await x.press()), 'D'); assert.equal(seen(await x.press()), 'A'); assert.equal(seen(await x.press()), 'B');
  x.mac.gone.add(x.at.D.window); assert.equal(seen(await x.press()), 'A', 'a window that is gone is skipped'); x.done();
});
test('nothing to go to: one place stays, none is refused, neither starts anything', async () => {
  const x = await rig(['A']); assert.equal(seen(await x.press()), 'A'); assert.deepEqual(x.mac.log, [], 'already there'); x.mac.quit(x.at.A); assert.equal(seen(await x.press()), 'no_place'); assert.deepEqual(x.mac.opened, []); x.done();
});
test('one entry for each terminal instance; same project and window with another pane is another place', async () => {
  const x = await rig([]); const a = x.mac.add('pi', 'NT9', { pane: '%1', window: 5 }), b = x.mac.add('pi', 'NT9', { pane: '%2', window: 5 });
  await x.visit(a); await x.visit(b); await x.visit(a); await x.visit(b); assert.equal(x.r.places.length, 2);
  assert.equal((await x.press('pi')).detail.place, x.r.places.find(p => p.pane === '%1').id); assert.equal(x.mac.front, a); x.done();
});
test('places follow their window and pane; a changed session stays the same place', async () => {
  const x = await rig(['B', 'A']); x.at.B.desktop = 4; x.at.B.space = 1458; await x.r.watch(); const b = x.r.places.find(p => p.project === 'B'); assert.deepEqual([b.desktop, b.space], [4, 1458]);
  x.at.B.session = 'other'; x.at.B.window = 77; await x.visit(x.at.B); assert.equal(x.r.places.length, 2); assert.deepEqual([b.session, b.window], ['other', 77]); x.done();
});
test('unclear focus, a focus that moves during the check, and a failed scan record nothing', async () => {
  const x = await rig(['B', 'A']); const before = x.r.places.map(p => p.visited);
  x.mac.front = 'unsure'; await x.r.watch(); assert.equal(x.r.view().unsure, true); assert.equal(x.r.here, null);
  x.mac.front = x.at.B; x.mac.moved = true; await x.r.watch(); x.mac.moved = false; assert.equal(x.r.here, null);
  x.mac.down = true; await x.r.watch(); x.mac.down = false; assert.deepEqual(x.r.places.map(p => p.visited), before); assert(x.r.places.every(p => p.live)); x.done();
});
test('a switch that cannot be proven is reported and leaves the history alone', async () => {
  const x = await rig(['B', 'A']); const v = x.r.places.map(p => p.visited); x.mac.stuck = true; assert.equal((await x.press()).reason, 'place_unverified'); assert.deepEqual(x.r.places.map(p => p.visited), v);
  x.mac.refuse = 'dry_run'; x.pass(9000); assert.equal((await x.press()).reason, 'dry_run'); assert.deepEqual(x.r.places.map(p => p.visited), v); x.done();
});
test('a window only passed through is not recorded', async () => {
  const x = await rig(['B', 'A'], 'codex', { settleMs: 40 }); const c = x.mac.add('codex', 'C'); x.mac.front = c; x.r.poke(); await tick(10); x.mac.front = x.at.A; x.r.poke(); await tick(90); assert(!x.r.places.some(p => p.project === 'C')); x.done();
});
test('a look already under way cannot overwrite a newer press', async () => {
  const x = await rig(['B', 'A']); let open; const hold = new Promise(r => { open = r; }); x.mac.pause = () => hold; const w = x.r.watch(); await tick(); x.mac.pause = null; assert.equal(seen(await x.press()), 'B'); open(); await w;
  assert.equal(x.r.get(x.r.here).project, 'B'); assert(x.r.round, 'the round survives'); x.done();
});
test('history survives a restart; exited sessions need an explicit resume and never run twice', async () => {
  const x = await rig(); x.mac.quit(x.at.B); x.done();
  const r = new Recall({ mac: x.mac, file: x.file, verifyMs: 1 }); assert.equal(r.places.length, 4); assert(r.places.every(p => !p.live), 'nothing counts as running before it is checked');
  await r.watch(); const b = r.places.find(p => p.project === 'B'); assert.equal(b.live, false); assert(!r.order('codex').includes(b.id));
  assert.equal((await r.go(b.id)).reason, 'place_exited'); assert.deepEqual(x.mac.opened, []);
  const copy = x.mac.add('codex', 'copy', { session: b.session }); x.mac.front = 'Finder'; x.mac.insts.push(); r.places.push({ ...b, id: 'copy0000', key: copy.key, window: copy.window }); assert.equal((await r.resume(b.id)).reason, 'session_busy'); x.mac.quit(copy); r.places = r.places.filter(p => p.id !== 'copy0000');
  assert.equal((await r.resume(b.id)).detail.did, 'resumed'); assert.deepEqual(x.mac.opened, [{ cli: 'codex', do: 'resume', session: b.session }]);
  assert.equal(r.places.filter(p => p.session === b.session).length, 1); assert.equal(r.here, b.id, 'the same place, running again'); assert.equal((await r.resume(b.id)).reason, 'place_running');
  await r.launch('pi'); assert.deepEqual(x.mac.opened.at(-1), { cli: 'pi', do: 'launch' }); assert.equal((await r.go('nope0000')).reason, 'place_gone'); r.stop();
});
test('the file is private and holds positions only; a damaged file is ignored', async () => {
  const x = await rig(); const text = fs.readFileSync(x.file, 'utf8'); assert.equal(fs.statSync(x.file).mode & 0o77, 0);
  assert.deepEqual(Object.keys(JSON.parse(text).places[0]).sort(), ['cli', 'client', 'id', 'key', 'owned', 'pane', 'project', 'session', 'socket', 'space', 'term', 'tty', 'visited', 'window']);
  assert(!/"key"|session-\d/.test(JSON.stringify(x.r.view()).replace(/"session":"[^"]{0,6}"/g, '')), 'the phone gets six characters of a session at most');
  fs.writeFileSync(x.file, '{oops'); assert.deepEqual(new Recall({ mac: x.mac, file: x.file }).places, []); x.done();
});
function tick(ms = 3) { return new Promise(r => setTimeout(r, ms)); }

test('verified client exposes only its own live siblings, never invents visits', async () => {
  const { mac, r, file, names, visit, done } = await rig([]);
  const add = (name, key) => mac.add('codex', name, { fg: true, tmux: { clients: [{ key }] } });
  const a = add('A', 'a'), b = add('B', 'a'); add('C', 'c');
  const locate = mac.locate.bind(mac);
  mac.locate = async () => ({ ...await locate(), verifiedTTY: true, client: 'a' });
  mac.project = i => i.project;
  await visit(a);
  assert.deepEqual(names(), ['B', 'A']);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)).places.map(p => p.project), ['A']);
  await visit(b);
  assert.deepEqual(names(), ['A', 'B']);
  done();
});

test('cold start finds attached background panes without visits or changing focus', async () => {
  const { mac, r, file, names, done } = await rig([]);
  const a = mac.add('codex', 'background', { fg: true, pane: '%0' });
  mac.add('codex', 'detached', { fg: true, pane: '%1' });
  mac.project = i => i.project;
  mac.discover = async () => new Map([[a.key, { term: 'com.googlecode.iterm2', window: a.window, client: 'client' }]]);
  await r.look();
  assert.deepEqual(names(), ['background']);
  assert.equal(r.here, null);
  assert.deepEqual(mac.log, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)).places, []);
  done();
});

test('DSH has a private recall queue and preserves the three legacy columns', async () => {
  const x = await rig(['A','B','C'], 'dsh-tui');
  assert.equal(x.r.view().clis.length,3);
  assert.equal(x.r.view().dsh.queue.length,3);
  assert.equal(seen(await x.press()),'B');
  assert.equal(seen(await x.press()),'A');
  x.done();
});

test('a replaced terminal window rebinds the same pane without adding a visit', async () => {
  const {mac,r,done} = await rig([]);
  const i = mac.add('pi','test',{fg:true,pane:'%2'});
  i.tmux.clients = [{key:'one'}];
  mac.project = x=>x.project;
  mac.discover = async () => new Map([[i.key,{client:'one',window:i.window,term:'com.googlecode.iterm2'}]]);
  await r.look();
  const old = r.places[0];
  mac.gone.add(i.window); i.window += 100;
  await r.look(); await r.look();
  assert.equal(r.places.length,1);
  assert.equal(r.places[0].id,old.id);
  assert.equal(old.window,i.window);
  assert.equal(old.lost,null);
  assert.equal(old.visited,0);
  done();
});

test('an entire 33-place walk preserves slots two and three; overflow stays addressable', async () => {
 const x=await rig(Array.from({length:33},(_,i)=>'proj-'+i));
 try{
  const channel=()=>x.r.view().clis.find(c=>c.cli==='codex');
  const ids=channel().queue;
  assert.equal(channel().places.length,33);
  for(let i=0;i<34;i++){
   const target=ids[i%33];assert.equal((await x.press()).detail.place,target);
   const after=channel();assert.equal(after.queue[0],ids[(i+1)%33]);
   assert.deepEqual(after.pinned,ids.slice(1,3));assert.equal(after.step,i%33+1);
   x.pass(200);
  }
 }finally{x.done()}
});
