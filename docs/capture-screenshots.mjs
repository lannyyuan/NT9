// Run with the repository's Playwright Chromium installed. No native Host is started.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { Actions } from '../server/actions.mjs';
import { DEFAULT_CONFIG } from '../server/config.mjs';
import { Devices } from '../server/devices.mjs';
import { Gateway } from '../server/gateway.mjs';
import { Preferences } from '../server/preferences.mjs';
import { FakeHelper } from '../test/fake-helper.mjs';
import { FakeMac } from '../test/fake-mac.mjs';

const output = fileURLToPath(new URL('./screenshots/', import.meta.url));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'nt9-docs-'));
const config = JSON.parse(await fs.readFile(DEFAULT_CONFIG, 'utf8'));
config.hostName = 'Demo Mac';
config.dictate = { mode: 'startstop', hotkey: 'f5', stopHotkey: 'f6' };
const helper = new FakeHelper();
const mac = new FakeMac();
const devices = new Devices(scratch);
const actions = new Actions(config, helper, undefined, {}, { mac, verifyMs: 1 });
actions.prefs = new Preferences(scratch, async () => null);
actions.fresh = cli => ({ cli, folder: 'demo', reason: null });

const gateway = new Gateway({ config, devices, actions });
const screenshots = [];
let browser;
try {
  // Same fixture setup as test/ui/client.test.mjs and test/ui/i18n.test.mjs.
  for (const [cli, project, desktop] of [
    ['claude', 'Atlas', 1], ['claude', 'Field Notes', 2],
    ['codex', 'Demo API', 2], ['codex', 'Tutorial', 3],
    ['pi', 'Sketchbook', 4], ['pi', 'Garden', 5],
    ['dsh-tui', 'Test Bench', 6], ['codex', 'Example', 3],
  ]) {
    mac.front = mac.add(cli, project, { desktop });
    await actions.recall.watch();
  }
  await gateway.listen(0, '127.0.0.1');
  const origin = `http://127.0.0.1:${gateway.port}`;
  browser = await chromium.launch({ args: ['--disable-background-networking', '--no-proxy-server'] });
  const ctx = await browser.newContext({
    viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true,
    locale: 'en-US', serviceWorkers: 'block',
  });
  await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await ctx.routeWebSocket('**/*', route => {
    if (route.url() === `ws://127.0.0.1:${gateway.port}/ws`) route.connectToServer();
    else route.close();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const show = selector => page.locator(selector).waitFor({ state: 'visible' });
  const heading = async (selector, expected) => {
    await page.waitForFunction(([s, value]) => document.querySelector(s)?.textContent === value, [selector, expected]);
    await show(selector);
  };
  const tap = selector => page.locator(selector).tap();
  const key = i => `[data-key="${i}"]`;
  const shot = async name => {
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(new URL(page.url()).hash, '');
    const file = `${name}.png`;
    await page.screenshot({ path: path.join(scratch, file) });
    screenshots.push(file);
  };

  await page.goto(origin);
  await heading('#sheet h1', 'Connect to your Mac');
  assert.equal(await page.locator('#code').inputValue(), '');
  await shot('01-pairing');
  await page.locator('#code').fill(devices.newCode());
  await tap('#go');
  await show('#check');
  assert.equal(await page.locator('#check').textContent(), gateway.waiting.check);
  assert.equal(gateway.confirm(true), true);
  await heading('#sheet h1', 'Connected to Demo Mac');
  await shot('02-setup');
  await tap('#done');
  await heading('#mode', 'Agent');
  await show('.agents');
  await shot('03-agent');
  await tap('#more');
  await tap('[data-show="codex"]');
  await heading('#mode', 'Codex');
  await shot('04-agent-places');
  await tap(key(1));
  await heading('#mode', 'Workspace');
  await show('[data-act="ws.back"]');
  await shot('05-workspace');
  await tap(key(2));
  await heading('#mode', 'Magic Key');
  assert.equal(await page.locator('.magicC1 button').count(), 8);
  await shot('06-magic');
  await tap(key(3));
  await heading('#mode', 'Quick delete');
  await shot('07-quick-delete');
  await page.locator(key(3)).click({ delay: 650 });
  await heading('#mode', 'Trackpad');
  await show('#pad');
  await shot('08-trackpad');
  await tap(key(4));
  await heading('#mode', 'Dictate');
  await heading('#panel .center b', 'Start sent. Press again to stop');
  await shot('09-dictate');
  await tap(key(4));
  await tap(key(0));
  await tap('#gear');
  await heading('#sheet header strong', 'Settings');
  await shot('10-settings');
  await tap('#connections');
  await show('[data-path="usb"]');
  await shot('11-connections');
  await tap('#tab_general');
  await show('[data-lang="en"][aria-pressed="true"]');
  await shot('12-interface-language');
  await tap('#tab_keys');
  await tap('#editPhrases');
  await tap('[data-turn="phrase"][data-by="1"]');
  await tap('[data-phrase="fr"]');
  await show('[data-phrase="fr"][aria-pressed="true"]');
  await shot('13-phrase-language');

  assert.deepEqual(errors, []);
  assert.deepEqual(helper.effects().map(({ cmd }) => cmd), ['del', 'hotkey', 'hotkey']);
  await fs.mkdir(output, { recursive: true });
  for (const file of screenshots) await fs.copyFile(path.join(scratch, file), path.join(output, file));
  console.log(`Captured ${screenshots.length} English screenshots at 1688×780.`);
} finally {
  try {
    await browser?.close();
  } finally {
    try {
      if (gateway.server?.listening) await gateway.close();
    } finally {
      await fs.rm(scratch, { recursive: true, force: true });
    }
  }
}
