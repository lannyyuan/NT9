import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { DEFAULT_CONFIG, ROOT } from '../../server/config.mjs';
import { Devices } from '../../server/devices.mjs';
import { Actions } from '../../server/actions.mjs';
import { Gateway } from '../../server/gateway.mjs';
import { FakeHelper } from '../fake-helper.mjs';

const VIEWS = [[320, 568], [390, 844], [667, 375], [844, 390]], shots = path.join(ROOT, 'test', 'artifacts');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dirNew = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nt9-'));

for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) test(name, async t => {
  const browser = await type.launch(); t.after(() => browser.close());
  async function rig(st, { clock = true, view = [844, 390], edit } = {}) {
    const config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')); config.hostName = 'Lanny-MacBook-Pro'; config.dictate = { mode: 'startstop', hotkey: 'f5', stopHotkey: 'f6' }; edit?.(config);
    const helper = new FakeHelper(), devices = new Devices(dirNew()), gw = await new Gateway({ config, devices, actions: new Actions(config, helper), limits: { burst: 1000, perSecond: 1000, lockEveryMs: 0 } }).listen(0);
    helper.on('event', () => gw.refresh());
    const ctx = await browser.newContext({ viewport: { width: view[0], height: view[1] }, hasTouch: true, deviceScaleFactor: 2 }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebSocket/.test(m.text())) errors.push(m.text()); });
    st.after(async () => { await ctx.close(); await gw.close(); });
    if (clock) await page.clock.install({ time: new Date() });
    const url = `http://localhost:${gw.port}/`;
    await page.goto(`${url}#p=${devices.newCode()}`); await page.waitForSelector('#check'); assert.equal(await page.textContent('#check'), gw.waiting.check, 'phone and Mac show the same number');
    assert.equal(new URL(page.url()).hash, '', 'code leaves the address bar'); gw.confirm(true);
    await page.click('#done'); await page.waitForSelector('#app.live');
    if (clock) await page.clock.pauseAt(new Date(Date.now() + 1500));
    // Pointer events with explicit times, so boundaries are exact and independent of machine load.
    const ev = (sel, kind, at, d = {}) => page.evaluate(([sel, kind, at, d]) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(); const e = new PointerEvent('pointer' + kind, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: kind === 'move' ? -1 : 0, clientX: r.x + r.width / 2 + (d.x || 0), clientY: r.y + r.height / 2 + (d.y || 0) }); Object.defineProperty(e, 'timeStamp', { value: at }); el.dispatchEvent(e); }, [sel, kind, at, d]);
    let now = 1000; const key = i => `[data-key="${i}"]`;
    const hold = async (sel, ms, end = 'up', d) => { await ev(sel, 'down', now); if (clock) await page.clock.runFor(ms); now += ms; await ev(sel, end, now, d); now += 1000; await sleep(40); };
    const mode = () => page.textContent('#mode'), sent = () => helper.effects().map(e => e.cmd + (e.unit ? '.' + e.unit : '') + (e.n ? '.' + e.n : '') + (e.key ? '.' + e.key : ''));
    return { page, helper, gw, devices, ev, key, hold, mode, sent, errors, url, ctx, tick: ms => page.clock.runFor(ms), at: () => now, skip: ms => { now += ms; } };
  }

  await t.test('BLE setup keeps GATT during system prompt, retries and cancels safely',async st=>{
    const {page,gw,errors,sent}=await rig(st);
    let hints=0;gw.on('ble_setup',()=>hints++);
    await page.evaluate(()=>{
      window.selectCount=0;window.disconnects=0;
      const tx=new EventTarget();
      tx.startNotifications=()=>new Promise(()=>{});
      const d=new EventTarget();d.id='test';
      d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>tx})}),disconnect:()=>disconnects++};
      Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{selectCount++;return d}}});
    });
    await page.click('#gear');await page.click('#connections');await page.click('[data-path="ble"]');
    await page.clock.runFor(600);
    assert.match(await page.textContent('#btTitle'),/通知栏/);
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
    assert.equal(await page.evaluate(()=>disconnects),0);
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    await page.clock.runFor(41000);assert.equal(await page.locator('#btRetry').count(),1);
    await page.click('#btRetry');assert.equal(await page.evaluate(()=>selectCount),1);
    await page.click('#btCancel');await page.waitForSelector('#app.live');
    assert.equal(hints,1);assert.deepEqual(sent(),[]);assert.deepEqual(errors,[]);
  });
  if(name==='chromium') await t.test('USB bootstrap caches the keyboard; offline opens without network',async st=>{
    const {page,ctx}=await rig(st,{clock:false});
    await page.waitForFunction(()=>offlineUI && !!navigator.serviceWorker.controller);
    await page.click('#gear');await page.click('#connections');
    assert.equal(await page.locator('[data-path]').count(),3);
    await ctx.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#gear');
    assert.equal(await page.locator('.key').count(),5);
    assert.equal(await page.locator('#app.live').count(),0);
    await page.click('#gear');await page.click('#connections');
    assert.equal(await page.locator('[data-path="ble"]').count(),1);
  });

  await t.test('no clipping or scrolling in any view, theme, language or panel', async st => {
    const { page, errors, key, hold } = await rig(st, { clock: false });
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of VIEWS) {
      await page.setViewportSize({ width: w, height: h });
      for (const theme of ['mono', 'cool', 'warm']) for (const lang of ['zh', 'en']) {
        await page.evaluate(([a, b]) => { theme = a; lang = b; render(); }, [theme, lang]);
        for (const m of ['agent', 'magic', 'ws', 'del', 'pad', 'dict']) {
          const bad = await page.evaluate(m => { dictNote = t('已发出开始，再按停止', 'Start sent. Press again to stop'); mode = m; render(); const out = [], W = innerWidth, H = innerHeight;
            if (document.scrollingElement.scrollHeight > H || document.scrollingElement.scrollWidth > W) out.push('page scrolls');
            for (const el of document.querySelectorAll('button,#pad,.center,#bar')) { const r = el.getBoundingClientRect(); if (!r.width) continue; const n = (el.dataset.act || el.dataset.key || el.id || el.className) + (el.dataset.slot || ''); if (r.left < 0 || r.top < 0 || r.right > W + .5 || r.bottom > H + .5) out.push(n + ' outside'); if (el.tagName === 'BUTTON' && (r.width < 44 || r.height < 44)) out.push(n + ` ${r.width}x${r.height}`); if (el.scrollHeight > el.clientHeight + 1) out.push(n + ' content too tall'); }
            for (const el of document.querySelectorAll('.key span,.cell span,.act,#mode')) if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' || el.offsetWidth > el.parentElement.clientWidth) out.push('text cut: ' + el.textContent);
            return out; }, m);
          assert.deepEqual(bad, [], `${w}x${h} ${theme} ${lang} ${m}`);
        }
        await page.evaluate(() => { mode = 'magic'; render(); });
        if (name === 'chromium' && (lang === 'zh' || theme === 'cool')) await page.screenshot({ path: path.join(shots, `${w}x${h}-${theme}-${lang}.png`) });
      }
    }
    for (const [w, h] of VIEWS) { await page.setViewportSize({ width: w, height: h }); await page.click('#gear'); const over = await page.evaluate(() => { const s = document.querySelector('#sheet'); return [s.scrollWidth > s.clientWidth, s.scrollHeight > s.clientHeight]; }); assert.deepEqual(over, [false, false], `settings ${w}x${h}`); await page.click('#close'); }
    assert.deepEqual(errors, []);
  });

  await t.test('landscape keyboard stays on the right, including portrait viewports', async st => {
    const r = await rig(st);
    for (const [width, height] of [...VIEWS, [720, 264], [360, 686]]) {
      await r.page.setViewportSize({ width, height });
      const layout = await r.page.evaluate(() => {
        const panel = document.querySelector('#panel'), keys = [...document.querySelectorAll('.key')];
        const panelRect = panel.getBoundingClientRect(), portrait = innerHeight >= innerWidth;
        return {
          count: keys.length,
          right: keys.every((el, i) => {
            const b = el.getBoundingClientRect(), prev = keys[i - 1]?.getBoundingClientRect();
            return b.width >= 44 && b.height >= 44 && b.x >= 0 && b.y >= 0 &&
              b.bottom <= innerHeight + .5 && b.right <= innerWidth + .5 &&
              (portrait ? b.top > panelRect.bottom && (!prev || prev.left > b.right)
                        : b.left > panelRect.right && (!prev || prev.bottom < b.top));
          }),
          wide: panel.clientWidth > panel.clientHeight
        };
      });
      assert.deepEqual(layout, {count:5, right:true, wide:true}, width+'x'+height);
    }
    await r.page.tap(r.key(1));
    assert.equal(await r.mode(), 'Magic Key');
    await r.hold(r.key(3), 510);
    await r.ev('#pad','down',r.at());
    await r.ev('#pad','move',r.at()+20,{x:-12,y:24});
    await r.tick(50); await sleep(70);
    await r.ev('#pad','up',r.at()+90,{x:-12,y:24});
    const m = r.helper.effects().find(e=>e.cmd==='move');
    assert(m && m.dx > m.dy && m.dy > 0, JSON.stringify(m));
    assert.deepEqual(r.errors, []);
  });

  await t.test('Magic Key: 999 ms shows the panel, 1000 ms locks exactly once', async st => {
    const r = await rig(st);
    await r.hold(r.key(1), 999); assert.equal(await r.mode(), 'Magic Key'); assert.deepEqual(r.sent(), []);
    await r.hold(r.key(0), 50); await r.hold(r.key(1), 1000); assert.deepEqual(r.sent(), ['lock']); assert.equal(await r.mode(), 'Agent', 'release does not switch panels');
    await r.hold(r.key(1), 4000); assert.deepEqual(r.sent(), ['lock', 'lock']);
    await r.ev(r.key(1), 'down', r.at()); await r.tick(900); await r.ev(r.key(1), 'cancel', r.at() + 900); await r.tick(3000); await sleep(50); assert.equal(r.sent().length, 2, 'cancel stops the hold');
    assert.deepEqual(r.errors, []);
  });
  await t.test('Workspace: click only shows the panel, 250 ms double click goes back, 251 ms does not', async st => {
    const r = await rig(st), tap = async gap => { await r.ev(r.key(2), 'down', r.at()); await r.ev(r.key(2), 'up', r.at() + 40); await r.ev(r.key(2), 'down', r.at() + 40 + gap); await r.ev(r.key(2), 'up', r.at() + 80 + gap); r.skip(2000); await sleep(60); };
    await r.hold(r.key(2), 40); assert.equal(await r.mode(), 'Workspace'); assert.deepEqual(r.sent(), []); r.skip(1000);
    await tap(251); assert.deepEqual(r.sent(), []); await tap(250); assert.deepEqual(r.sent(), ['back']);
    await r.ev(r.key(2), 'down', r.at()); await r.ev(r.key(2), 'up', r.at() + 20); await r.ev('[data-slot="2"]', 'down', r.at() + 40); await r.ev('[data-slot="2"]', 'up', r.at() + 60); await r.ev(r.key(2), 'down', r.at() + 90); await r.ev(r.key(2), 'up', r.at() + 110); await sleep(60);
    assert.deepEqual(r.sent(), ['back', 'goto.2'], 'choosing a desktop cancels the pending double click');
    await sleep(150); assert(await r.page.$('.cell.cur[data-slot="2"]')); await r.hold('[data-slot="8"]', 40); assert.equal(r.sent().length, 2, 'unavailable desktop sends nothing'); assert.match(await r.page.textContent('#toast'), /没有这个桌面/);
  });
  await t.test('Workspace: unknown current desktop is not drawn; without shortcuts it falls back to left and right', async st => {
    const r = await rig(st); r.helper.current = null; r.gw.refresh(); await sleep(150); await r.hold(r.key(2), 40); assert.equal(await r.page.$('.cell.cur'), null);
    r.helper.direct = Array(9).fill(false); r.gw.refresh(); await sleep(150); assert.equal((await r.page.$$('.cell')).length, 2); await r.hold('[data-act="ws.left"]', 40); assert.deepEqual(r.sent(), ['step']);
  });
  await t.test('Backspace: 499 ms deletes one character, 500 ms opens the trackpad without deleting', async st => {
    const r = await rig(st);
    await r.hold(r.key(3), 499); assert.deepEqual(r.sent(), ['del.char']); assert.equal(await r.mode(), '快速删除');
    await r.tick(1500); await r.hold('[data-act="del.word"]', 40); await r.tick(1900); assert.equal(await r.mode(), '快速删除', 'use extends the panel'); await r.tick(200); assert.equal(await r.mode(), 'Agent');
    await r.hold(r.key(3), 500); assert.deepEqual(r.sent(), ['del.char', 'del.word']); assert.equal(await r.mode(), '触控板');
    await r.hold(r.key(3), 5000); assert.equal(r.sent().length, 2, 'no repeat while held');
    await r.ev('#pad', 'down', r.at()); await r.ev('#pad', 'up', r.at() + 80); await r.ev('#pad', 'down', r.at() + 500); await r.ev('#pad', 'move', r.at() + 520, { x: 30 }); await r.tick(40); await r.ev('#pad', 'up', r.at() + 560, { x: 30 }); r.skip(1000); await sleep(60);
    assert.deepEqual(r.sent().slice(2), ['tap', 'move']); await r.hold('[data-act="pad.copy"]', 30); assert.equal(r.sent().at(-1), 'copy'); await r.hold('[data-act="exit"]', 30); assert.equal(await r.mode(), 'Agent');
  });
  await t.test('Dictate: starts on press; 500 ms latches, 501 ms stops; cancel and blur end a hold', async st => {
    const r = await rig(st);
    await r.ev(r.key(4), 'down', r.at()); await sleep(60); assert.deepEqual(r.sent(), ['hotkey.f5']); await r.ev(r.key(4), 'up', r.at() + 500); r.skip(1500); await sleep(60); assert.equal(r.sent().length, 1);
    assert.match(await r.page.textContent('.center b'), /已发出开始/); assert(!/录音中/.test(await r.page.textContent('#panel')));
    await r.hold(r.key(4), 80); assert.deepEqual(r.sent(), ['hotkey.f5', 'hotkey.f6']);
    await r.hold(r.key(4), 501); assert.equal(r.sent().length, 4); await r.hold(r.key(4), 100, 'cancel'); assert.equal(r.sent().length, 6);
    await r.ev(r.key(4), 'down', r.at()); await sleep(50); await r.page.evaluate(() => dispatchEvent(new Event('blur'))); await sleep(60); assert.equal(r.sent().length, 8); await r.ev(r.key(4), 'up', r.at() + 900); await sleep(60); assert.equal(r.sent().length, 8);
  });
  await t.test('sliding off, a second finger, rotation and unset slots send nothing', async st => {
    const r = await rig(st);
    await r.hold('[data-slot="1"]', 50, 'up', { x: 400 }); await r.hold('[data-slot="5"]', 50); assert.deepEqual(r.sent(), []);
    await r.ev(r.key(1), 'down', r.at()); await r.page.setViewportSize({ width: 390, height: 844 }); await sleep(80); await r.tick(3000); await sleep(50); assert.deepEqual(r.sent(), [], 'rotation cancels a hold');
    assert.equal(await r.page.$('.key.down'), null);
  });
  await t.test('offline disables sending; reconnect restores the panel and replays nothing', async st => {
    const r = await rig(st, { clock: false }); await r.hold(r.key(1), 50);
    for (const ws of r.gw.wss.clients) ws.terminate(); await r.page.waitForFunction(() => !document.querySelector('#app').classList.contains('live'));
    await r.hold('[data-slot="1"]', 30); await r.hold(r.key(3), 30); assert.deepEqual(r.sent(), []); assert.match(await r.page.textContent('#toast'), /未发送/);
    await r.page.waitForSelector('#app.live'); await sleep(200); assert.deepEqual(r.sent(), []); assert.equal(await r.mode(), 'Magic Key');
    await r.page.reload(); await r.page.waitForSelector('#app.live'); assert.equal(await r.mode(), 'Magic Key', 'return visit opens the last panel without pairing'); await r.hold('[data-slot="1"]', 30); assert.deepEqual(r.sent(), ['app']);
    await r.page.waitForSelector('#toast:not([hidden])'); assert.match(await r.page.textContent('#toast'), /Mac 已确认/);
    r.gw.revoke('all'); await r.page.waitForSelector('#code'); await r.page.reload(); await r.page.waitForSelector('#code'); assert.deepEqual(r.errors, []);
  });
  await t.test('a rejected phrase shows why and what it would have sent', async st => {
    const r = await rig(st); r.helper.reply.phrase = { status: 'rejected', reason: 'has_draft' }; await r.hold(r.key(1), 50); await r.hold('[data-slot="6"]', 50); assert.match(await r.page.textContent('#toast'), /草稿.*继续/); assert(await r.page.$('.cell.fail'));
  });
});
