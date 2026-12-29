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

const output = fileURLToPath(new URL('./screenshots/r65/', import.meta.url));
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
await fs.mkdir(output,{recursive:true});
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
  await page.goto(origin+'/r6/');
  await heading('#sheet h1', 'Connect to your Mac');
  assert.equal(await page.locator('#code').inputValue(), '');
  await page.locator('#code').fill(devices.newCode());
  await tap('#go');
  await show('#check');
  assert.equal(await page.locator('#check').textContent(), gateway.waiting.check);
  assert.equal(gateway.confirm(true), true);
  await heading('#sheet h1', 'Connected to Demo Mac');
  await tap('#done');
  const shot = async name => {
    await page.waitForTimeout(550);
    console.log(name, (await page.locator('body').innerText()).slice(0,90).replaceAll('\n',' '));
    await page.screenshot({path:path.join(output,name+'.png')});
  };
  await shot('01-agent');
  await tap(key(1));await shot('02-workspace');
  await tap(key(2));await shot('03-magic');
  await tap(key(3));await shot('04-trackpad');
  await tap('#mode');await shot('05-keyboard');
  await tap('#mode');await tap(key(4));await show('#vTidy');await shot('06-dictate');
  await tap(key(4));await tap(key(0));await tap('#gear');
  await show('#pingM2');await tap('#pingM2');await shot('07-connection');
  await tap('[data-m2=display]');await shot('08-appearance');
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await gateway.close();
  await fs.rm(scratch,{recursive:true,force:true});
}
