// Desktop rules against the real helper with a simulated desktop list. Sends no keys, needs no window access.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Helper, buildHelper } from '../../server/helper.mjs';
import { ensureStateDir } from '../../server/config.mjs';

const ALL = [118, 119, 120, 121, 122, 123, 124, 125, 126, 79, 81];
const h = new Helper(buildHelper(ensureStateDir()), ['--sim-spaces']);
const events = []; h.on('event', e => events.push(e));
await new Promise(r => { h.on('event', e => e === 'up' && r()); h.start(); });
test.after(() => h.stop());
const sim = (ids, current, keys = ALL, extra = {}) => h.call('sim', { ids, current, keys, ...extra });
const ws = async () => (await h.call('caps')).detail.workspace;
const go = n => h.call('goto', { n }), back = () => h.call('back');

test('direct switch is confirmed by desktop id; 7 to 9 stay off with six desktops', async () => {
  await sim([6, 587, 7, 9, 8, 1458], 6);
  assert.deepEqual(await ws(), { count: 6, current: 1, direct: [true, true, true, true, true, true, false, false, false], step: true });
  assert.equal((await go(3)).status, 'confirmed'); assert.equal((await ws()).current, 3);
  assert.equal((await go(3)).status, 'confirmed', 'already there');
  for (const n of [7, 8, 9]) assert.equal((await go(n)).reason, 'no_space');
});
test('double press goes back and forth, and follows manual changes', async () => {
  await back(); assert.equal((await ws()).current, 1);
  await back(); assert.equal((await ws()).current, 3);
  await sim([6, 587, 7, 9, 8, 1458], 8);
  await back(); assert.equal((await ws()).current, 3);
  await back(); assert.equal((await ws()).current, 5);
});
test('history follows the desktop, not its number, after reordering', async () => {
  await sim([8, 6, 587, 9, 7, 1458], 8);
  await back(); assert.equal((await ws()).current, 5, 'desktop 7 moved from place 3 to 5');
});
test('a removed desktop is skipped, then nothing is left to go back to', async () => {
  await sim([6, 587, 9], 9);
  await back(); assert.equal((await ws()).current, 1, 'ids 7 and 8 are gone');
  await sim([6], 6); assert.equal((await back()).reason, 'no_history');
});
test('missing shortcuts are refused, not guessed; stepping still works', async () => {
  await sim([1, 2, 3], 1, [118, 79, 81]);
  assert.deepEqual((await ws()).direct.slice(0, 3), [true, false, false]);
  assert.equal((await go(2)).reason, 'no_hotkey');
  assert.equal((await h.call('step', { dir: 1 })).status, 'confirmed'); assert.equal((await ws()).current, 2);
  await sim([1, 2, 3], 2, []); assert.equal((await h.call('step', { dir: 1 })).reason, 'no_hotkey');
});
test('a switch that does not arrive is a timeout, and an unknown desktop is not marked', async () => {
  await sim([1, 2], 2); assert.equal((await h.call('step', { dir: 1 })).reason, 'no_confirm');
  await sim([1, 2], 99); assert.equal((await ws()).current, null);
  await back(); assert.equal((await ws()).current, 2, 'from full screen: the desktop left last');
});
test('silent changes are reported once', async () => {
  await sim([1, 2], 1); await ws(); events.length = 0;
  await h.call('recheck'); assert.equal(events.length, 0);
  await sim([1, 2, 3], 1); await h.call('recheck'); await h.call('recheck');
  assert.deepEqual(events, ['space']);
});
