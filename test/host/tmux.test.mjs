// Private tmux servers on their own sockets. The owner's tmux server is never contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { DEFAULT_CONFIG, ROOT } from '../../server/config.mjs';
import { Actions } from '../../server/actions.mjs';
import * as tm from '../../server/tmux.mjs';
import { FakeHelper } from '../fake-helper.mjs';
const IN = `nt9in${process.pid}`, OUT = `nt9out${process.pid}`, run = (s, ...a) => execFileSync('tmux', ['-L', s, '-f', '/dev/null', ...a], { encoding: 'utf8', env: { ...process.env, TMUX: '' } }), sleep = ms => new Promise(r => setTimeout(r, ms));
test('isolated tmux panes', async t => {
  t.after(() => { for (const s of [IN, OUT]) try { run(s, 'kill-server'); } catch {} });
  const tui = path.join(ROOT, 'test', 'host', 'fake-tui.mjs');
  run(IN, 'new-session', '-d', '-s', 'work', '-x', '100', '-y', '30', process.execPath, tui, 'idle');
  for (const m of ['draft', 'approval']) run(IN, 'new-window', '-t', 'work', process.execPath, tui, m);
  run(IN, 'new-window', '-t', 'work', '/bin/sh');
  const h = new FakeHelper(), c = JSON.parse(fs.readFileSync(DEFAULT_CONFIG)); h.front = 'com.apple.Terminal';
  const use = (n, command = ['node']) => { c.agents = [{ slot: 1, name: 'CC', kind: 'tmux', target: `work:${n}.0`, command, terminal: 'com.apple.Terminal', socket: IN, phrase: 'claude-code' }]; return new Actions(c, h, tm); };
  const go = a => a.run({ action: 'agent.select', slot: 1 }), say = a => a.run({ action: 'magic.trigger', slot: 6 }), screen = n => run(IN, 'capture-pane', '-p', '-t', `work:${n}.0`);
  for (let i = 0; i < 40 && ![0, 1, 2].every(n => screen(n).trim()); i++) await sleep(150); // drawing takes longer on a busy Mac
  await sleep(300);
  assert.equal((await go(use(0))).reason, 'tmux_detached');
  run(OUT, 'new-session', '-d', '-x', '100', '-y', '30', 'env', 'TMUX=', 'tmux', '-L', IN, 'attach', '-t', 'work'); await sleep(500);
  assert.equal((await go(use(9))).reason, 'tmux_missing'); assert.equal((await go(use(0, ['claude']))).reason, 'tmux_changed');
  assert.equal((await say(use(0))).reason, 'terminal', 'pane not in front');
  assert.equal((await go(use(0))).status, 'confirmed');
  const r = await say(use(0)); assert.equal(r.status, 'confirmed', JSON.stringify(r)); assert.match(screen(0), /sent:继续\n/);
  c.autoSubmit = false; assert.equal((await say(use(0))).detail.submitted, false); assert.match(screen(0), /sent:继续\n[^]*❯.继续/); c.autoSubmit = true;
  await go(use(1)); assert.equal((await say(use(1))).reason, 'has_draft'); assert.match(screen(1), /sent:\n/);
  await go(use(2)); assert.equal((await say(use(2))).reason, 'prompt_unclear');
  await go(use(3, ['sh', 'bash'])); assert.equal((await say(use(3, ['sh', 'bash']))).reason, 'prompt_unclear'); assert.doesNotMatch(screen(3), /继续/);
});
