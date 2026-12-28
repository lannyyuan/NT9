// Run with the repository's Playwright Chromium installed. No native Host is started.
import { execFileSync } from 'node:child_process';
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
  const frames = [];
  const shot = async name => {
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(new URL(page.url()).hash, '');
    const file = `${name}.png`;
    await page.waitForTimeout(260);
    const box = await page.locator('#keys .key.on').boundingBox();
    const clip = { x: Math.floor(box.x)-6, y: Math.floor(box.y)-6,
      width: Math.ceil(box.width)+12, height: Math.ceil(box.height)+12 };
    // Freeze a copy of the painted DOM. Long exports must not hold a simulated key down.
    frames.push({ name, clip, html: await page.evaluate(() => {
      const root = document.documentElement.cloneNode(true);
      root.querySelectorAll('script,link').forEach(el => el.remove());
      return '<!doctype html>'+root.outerHTML;
    }) });
    screenshots.push(file);
  };

  await page.goto(origin);
  await heading('#sheet h1', 'Connect to your Mac');
  assert.equal(await page.locator('#code').inputValue(), '');
  await page.locator('#code').fill(devices.newCode());
  await tap('#go');
  await show('#check');
  assert.equal(await page.locator('#check').textContent(), gateway.waiting.check);
  assert.equal(gateway.confirm(true), true);
  await heading('#sheet h1', 'Connected to Demo Mac');
  await tap('#done');
  await heading('#mode', 'Agent');
  await show('.agents');
  await shot('03-agent');
  await tap('#more');
  await tap('[data-show="codex"]');
  await heading('#mode', 'Codex');
  await tap(key(1));
  await heading('#mode', 'Workspace');
  await show('[data-act="ws.back"]');
  await shot('05-workspace');
  await tap(key(2));
  await heading('#mode', 'Magic Key 1/2');
  assert.equal(await page.locator('.magicC1 button').count(), 8);
  await shot('06-magic');
  await tap(key(3));
  await heading('#mode', '⇄ Keyboard');
  await show('#pad');
  await shot('07-input');
  await tap('#mode');
  await heading('#mode', '⇄ Trackpad');
  await show('.vk');
  await tap('#mode');
  await heading('#mode', '⇄ Keyboard');
  await show('#pad');
  await tap(key(4));
  await show('#vTidy');
  await page.waitForTimeout(650);
  await shot('09-dictate');
  await tap(key(4));
  await tap(key(0));
  await tap('#gear');
  await heading('#sheet header strong', 'Settings');
  await shot('10-settings');
  await tap('#connections');
  await show('[data-path="usb"]');
  await tap('#tab_general');
  await show('[data-lang="en"][aria-pressed="true"]');
  await tap('#tab_keys');
  await tap('#editPhrases');
  await tap('[data-turn="phrase"][data-by="1"]');
  await tap('[data-phrase="fr"]');
  await show('[data-phrase="fr"][aria-pressed="true"]');

  assert.deepEqual(errors, []);
  assert.deepEqual(helper.effects().map(({ cmd }) => cmd), ['hotkey', 'hotkey']);
  const still = await ctx.newPage();
  for (const {name, clip, html} of frames) {
    await still.setContent(html);
    await still.addStyleTag({content:'*{transition:none!important}.halo .beam{animation-play-state:paused!important}'});
    const beams = still.locator('.key.on .halo .beam');
    assert.equal(await beams.count(),2);
    const png = path.join(scratch,name+'.png');
    await still.screenshot({path:png});
    for(let i=0;i<90;i++){
      await beams.evaluateAll((els,ms)=>els.forEach(el=>el.getAnimations()[0].currentTime=ms),i*80);
      await still.screenshot({clip,path:path.join(scratch,i+'.png')});
    }
    const gif = name+'.gif';
    execFileSync('ffmpeg',['-v','error','-y','-filter_complex_threads','2',
      '-loop','1','-framerate','25/2','-i',png,'-framerate','25/2','-i',path.join(scratch,'%d.png'),
      '-filter_complex',`[0][1]overlay=${clip.x*2}:${clip.y*2}:shortest=1:format=rgb,scale=1098:508:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
      '-loop','0',path.join(scratch,gif)]);
    screenshots.push(gif);
    console.log('Rendered',gif);
  }
  await fs.mkdir(output, { recursive: true });
  for (const file of screenshots) await fs.copyFile(path.join(scratch, file), path.join(output, file));
  await import("./build-gallery.mjs");
  console.log(`Captured ${frames.length} English screens as PNG and animated GIF.`);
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
