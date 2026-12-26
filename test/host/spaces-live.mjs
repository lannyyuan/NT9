// Supervised: really switches desktops through a private loopback service, then returns.
// Usage: node test/host/spaces-live.mjs [other desktop, default 2]. Refuses unless the console has been idle.
import assert from 'node:assert/strict';
import { Probe, busy, rememberKeys, loadConfig, service, sleep, tempHome, touched, BUILD } from './live.mjs';
import { Helper, buildHelper } from '../../server/helper.mjs';

const home = tempHome(), other = Number(process.argv[2] ?? 2), probe = new Probe(home);
const start = await probe.read(), why = busy(start);
if (why.length || start.displays !== 1) { console.log('BLOCKED:', why.join(', ') || 'more than one display'); process.exit(2); }
const from = start.spaces.indexOf(start.current[0]) + 1, id = n => start.spaces[n - 1];
assert(from > 0 && other !== from && other <= start.spaces.length);
console.log(`start: desktop ${from} (id ${id(from)}) of ${start.spaces.length}, front ${start.front}, idle ${Math.round(Math.min(...Object.values(start.idle)))} s`);

const s = await service(home, loadConfig(home));
const outside = new Helper(buildHelper(BUILD(home)), []); // a second process stands in for the person switching by hand
await new Promise(r => { outside.on('event', e => e === 'up' && r()); outside.start(); });
let keys = 0, stopped = false, ok = 0;
async function step(name, act, wantDesktop, want = 'confirmed') {
  const now = await probe.read();
  if (touched(start, now, keys)) { stopped = true; throw new Error(`person active before "${name}": stopped`); }
  keys++;
  const t = performance.now(), r = await act(), ms = Math.round(performance.now() - t);
  await sleep(700);
  const seen = await probe.read(), at = start.spaces.indexOf(seen.current[0]) + 1;
  const pass = (r.reason ?? r.status) === want && at === wantDesktop;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}: ${r.status}${r.reason ? ' ' + r.reason : ''} in ${ms} ms, now desktop ${at} (id ${seen.current[0]}), front ${seen.front}`);
  if (!pass) throw new Error(name);
  ok++;
}
let failed = null;
try {
  const p = s.phone, w = s.ready.state.workspace;
  assert.deepEqual([w.count, w.current], [start.spaces.length, from]);
  console.log(`phone sees: ${w.count} desktops, current ${w.current}, direct ${w.direct.map((d, i) => d ? i + 1 : '-').join(' ')}`);
  for (let n = w.count + 1; n <= 9; n++) await step(`goto ${n} is refused`, () => p.do('ws.goto', { slot: n }), from, 'no_space');
  await step(`goto ${other}`, () => p.do('ws.goto', { slot: other }), other);
  await step('double press back', () => p.do('ws.back'), from);
  await step('double press again', () => p.do('ws.back'), other);
  await step(`goto ${from}`, () => p.do('ws.goto', { slot: from }), from);
  const dir = other > from ? 1 : -1;
  if (Math.abs(other - from) === 1) {
    await step('switched by another process', () => outside.call('step', { dir }), other);
    const st = await p.next(m => m.type === 'state' && m.state.workspace.current === other); assert(st);
    await step('double press follows it', () => p.do('ws.back'), from);
    await step('step there', () => p.do(dir > 0 ? 'ws.right' : 'ws.left'), other);
    await step('step back', () => p.do(dir > 0 ? 'ws.left' : 'ws.right'), from);
  }
} catch (e) { failed = e; console.log(String(e.message)); } finally {
  let end = await probe.read();
  if (end.current[0] !== start.current[0] && !stopped) { await outside.call('goto', { n: from }); await sleep(700); end = await probe.read(); }
  console.log(`end: desktop ${start.spaces.indexOf(end.current[0]) + 1}, front ${end.front}, top window ${end.windows[0]?.id === start.windows[0]?.id ? 'unchanged' : 'changed'}, front ${end.front === start.front ? 'unchanged' : 'changed'}, mouse ${touched(start, end, 1e9) ? 'used' : 'untouched'}, keys seen ${end.count.key - start.count.key} (sent at most ${keys})`);
  if (!touched(start, end, keys)) rememberKeys(end);
  await s.close(); outside.stop(); probe.stop();
}
console.log(`${ok} steps ok, ${failed ? 1 : 0} failed`); process.exit(failed ? 1 : 0);
