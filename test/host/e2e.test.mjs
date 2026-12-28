// Browser page -> real service -> real helper -> real front app. Only Finder is brought forward.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT, stateDir } from '../../server/config.mjs';
import { buildHelper } from '../../server/helper.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('phone page switches a real app and gets a real confirmation', async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'n9')), bin = buildHelper(stateDir());
  fs.mkdirSync(path.join(home, 'bin'));
  fs.copyFileSync(bin, path.join(home, 'bin', path.basename(bin)));
  const env = { ...process.env, NT9_HOME: home }, cli = path.join(ROOT, 'bin', 'nt9.mjs');
  const nt9 = c => execFileSync(process.execPath, [cli, c], { env, encoding: 'utf8' });
  const p = spawn(process.execPath, [cli, 'start', '--port', '0'], { env });
  let out = '';
  p.stdout.on('data', d => { out += d; });
  t.after(() => p.kill());
  for (let i = 0; i < 100 && !out.includes('q 停止'); i++) await sleep(100);

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('WebSocket')) errors.push(m.text()); });

  await page.goto(/http:\S+#p=\S{8}/.exec(out)[0]);
  await page.waitForSelector('#check');
  await sleep(200);
  assert(out.includes(await page.textContent('#check')), 'terminal and phone show the same number');
  nt9('confirm');
  await page.click('[data-lang="zh-CN"]'); await page.click('#done');
  await page.click('[data-key="1"]');
  await page.click('[data-act="magic.trigger"][data-slot="2"]');
  await page.waitForSelector('.cell.done[data-slot="2"]', { timeout: 4000 });
  assert.match(await page.textContent('#toast'), /Mac 已确认/);

  await page.click('[data-slot="5"]');
  await page.waitForSelector('#toast.bad');
  assert.match(await page.textContent('#toast'), /未授权接收短语.*同意/);

  nt9('stop');
  await page.waitForFunction(() => !document.querySelector('#app').classList.contains('live'));
  assert.deepEqual(errors, []);
});
