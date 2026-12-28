import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { DEFAULT_CONFIG } from '../../server/config.mjs';
import { Devices } from '../../server/devices.mjs';
import { Actions } from '../../server/actions.mjs';
import { Gateway } from '../../server/gateway.mjs';
import { Preferences } from '../../server/preferences.mjs';
import { FakeHelper } from '../fake-helper.mjs';
import { FakeMac } from '../fake-mac.mjs';
import { LOCALES, catalog } from '../catalog.mjs';

const VIEWS = [[320, 568], [568, 320], [640, 320], [667, 375], [844, 390], [390, 844]], sleep = ms => new Promise(r => setTimeout(r, ms));
const NATIVE = ['English', '简体中文', '繁體中文', '日本語', '한국어', 'Français', 'Deutsch', 'Español', 'Português', 'Italiano', 'Русский'];
const row = k => catalog().find(r => r.key === k).cells, say = (k, l) => row(k)[LOCALES.indexOf(l)];
const SHOTS = process.env.NT9_SHOTS;

for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) test(`languages in ${name}`, async t => {
  const browser = await type.launch(); t.after(() => browser.close());
  async function rig(st, { saved, done = true, view = [844, 390], locale = 'zh-CN', edit } = {}) {
    const config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')); config.hostName = 'Lanny-MacBook-Pro'; config.dictate = { mode: 'toggle', hotkey: 'f5' }; edit?.(config);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nt9i-')), helper = new FakeHelper(), devices = new Devices(dir), mac = new FakeMac(), asked = [];
    const actions = new Actions(config, helper, undefined, {}, { mac, verifyMs: 1 }); actions.prefs = new Preferences(dir, async (...x) => { asked.push(x); return null; }); actions.fresh = cli => ({ cli, folder: 'work', reason: null });
    for (const [c, n] of [['codex', 'B'], ['codex', 'A'], ['claude', 'NT9']]) { mac.front = mac.add(c, n); await actions.recall.watch(); }
    const gw = await new Gateway({ config, devices, actions, limits: { burst: 1000, perSecond: 1000, lockEveryMs: 0 } }).listen(0);
    // The browser itself is set to Chinese: only a saved choice may move the page away from English.
    const ctx = await browser.newContext({ viewport: { width: view[0], height: view[1] }, hasTouch: true, locale }), page = await ctx.newPage(), errors = []; page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message)); st.after(async () => { await ctx.close(); await gw.close(); });
    const url = `http://localhost:${gw.port}/`;
    if (saved !== undefined) { await page.goto(url); await page.evaluate(v => localStorage.setItem('nt9.lang', v), saved); await page.goto('about:blank'); }
    await page.goto(`${url}#p=${devices.newCode()}`); await page.waitForSelector('#check'); const check = await page.textContent('#sheet h1'); gw.confirm(true); await page.waitForSelector('#done');
    if (done) { await page.click('#done'); await page.waitForSelector('#app.live'); }
    const key = i => page.click(`[data-key="${i}"]`), names = () => page.locator('.key').allTextContents(), typed = () => helper.effects().filter(e => e.cmd === 'phrase').map(e => e.text);
    const choose = async (attr, l) => { for (let i = 0; i < 12 && !await page.locator(`[data-${attr}="${l}"]`).count(); i++) await page.click(`[data-turn="${attr}"][data-by="1"]`); await page.click(`[data-${attr}="${l}"]`); };
    return { page, helper, actions, gw, dir, ctx, url, errors, check, key, names, typed, asked, choose };
  }

  await t.test('first use is English everywhere, whatever the browser prefers', async st => {
    const r = await rig(st, { done: false }); assert.equal(r.check, say('pair.confirmTitle', 'en')); assert.equal(await r.page.getAttribute('html', 'lang'), 'en');
    assert.match(await r.page.textContent('#sheet h1'), /^Connected to /); assert.equal(await r.page.textContent('#done'), 'Start'); await r.page.click('#done'); await r.page.waitForSelector('#app.live');
    assert.deepEqual(await r.names(), ['Agent', 'Workspace', 'Magic Key', 'Backspace', 'Dictate']); assert.equal(await r.page.textContent('#mode'), 'Agent');
    await r.page.reload(); await r.page.waitForSelector('#app.live'); assert.deepEqual(await r.names(), ['Agent', 'Workspace', 'Magic Key', 'Backspace', 'Dictate']); assert.equal(await r.page.evaluate(() => localStorage.getItem('nt9.lang')), null, 'the default is not written as if it had been chosen');
    await r.key(2); await r.page.click('[data-slot="6"]'); await sleep(80); assert.deepEqual(r.typed(), ['continue']); assert.deepEqual(r.errors, []);
  });
  await t.test('a saved choice survives, the old zh means simplified, nonsense means English', async st => {
    const r = await rig(st, { saved: 'zh' }); assert.deepEqual(await r.names(), ['智能体', '工作区', '魔法键', '退格', '听写']); assert.equal(await r.page.getAttribute('html', 'lang'), 'zh-CN');
    for (const [v, l] of [['en', 'en'], ['zh-TW', 'zh-TW'], ['ru', 'ru'], ['xx', 'en'], ['', 'en'], ['__proto__', 'en'], ['constructor', 'en'], ['ZH', 'en']]) { await r.page.evaluate(v => localStorage.setItem('nt9.lang', v), v); await r.page.reload(); await r.page.waitForSelector('#app.live'); assert.equal(await r.page.getAttribute('html', 'lang'), l, v); assert.equal((await r.names())[4], say('key.dict', l)); }
  });
  await t.test('a missing translation shows English, never a blank or a key', async st => {
    const r = await rig(st, { saved: 'de' }); await r.page.evaluate(() => { TEXT['key.dict'][LANGS.indexOf('de')] = ''; TEXT['key.del'].length = 3; render(); }); assert.deepEqual((await r.names()).slice(3), ['Backspace', 'Dictate']);
  });
  await t.test('all eleven can be reached by paging in setup and settings, by their own names, and are kept', async st => {
    const r = await rig(st, { done: false }), seen = [];
    for (let i = 0; i < 12; i++) { for (const n of await r.page.locator('#sheet [data-lang]').allTextContents()) if (!seen.includes(n)) seen.push(n); await r.page.click('[data-turn="lang"][data-by="1"]'); }
    assert.deepEqual([...seen].sort(), [...NATIVE].sort()); await r.choose('lang', 'ko'); assert.equal(await r.page.textContent('#done'), say('start', 'ko')); await r.page.click('#done');
    for (const l of LOCALES) { await r.page.click('#gear'); await r.page.click('#advancedPrefs'); await r.page.click('#tab_general'); await r.choose('lang', l); assert.equal(await r.page.textContent('#tab_general'), say('cat.general', l)); assert.equal(await r.page.getAttribute(`[data-lang="${l}"]`, 'aria-pressed'), 'true'); await r.page.click('#close'); await r.page.reload(); await r.page.waitForSelector('#app.live'); assert.equal((await r.names())[0], say('key.agent', l)); }
    assert.deepEqual(r.errors, []);
  });
  await t.test('page language and phrase language are separate; the host keeps the phrases', async st => {
    const r = await rig(st); const press = async () => { await r.page.waitForTimeout(820); await r.key(2); await r.page.click('[data-slot="6"]'); await sleep(80); return r.typed().at(-1); };
    await r.page.click('#gear'); await r.page.click('#advancedPrefs'); await r.page.click('#tab_general'); await r.choose('lang', 'ja'); await r.page.click('#close'); assert.equal(await press(), 'continue', 'changing the page does not change what is typed');
    await r.page.click('#gear'); await r.page.click('#bindings'); await r.page.click('#editPhrases'); await r.choose('phrase', 'fr'); await r.page.waitForFunction(() => S.prefs.phraseLang === 'fr'); assert.equal(await r.page.getAttribute('html', 'lang'), 'ja');
    assert.match(await r.page.textContent('#phraseNote'), /Français/); await r.page.click('#phrase6'); await sleep(80); assert.equal(r.asked.length, 1); assert.match(r.asked[0][1].prompt, /Français/); assert(/[\u3040-\u30ff]/.test(r.asked[0][1].save + r.asked[0][1].cancel), 'the dialog follows the page');
    await r.page.click('#close'); assert.equal(await press(), 'Continuez'); assert.equal(JSON.parse(fs.readFileSync(path.join(r.dir, 'panel-settings.json'))).phraseLang, 'fr');
    await r.page.evaluate(() => localStorage.setItem('nt9.lang', 'en')); await r.page.reload(); await r.page.waitForSelector('#app.live'); assert.equal(await press(), 'Continuez');
    assert.deepEqual(await r.page.locator('.phrases .cell span').allTextContents(), ['Fix & test', 'Progress', 'ACK', 'Agree', 'Review', 'CONT'], 'captions follow the page, in C1 order'); assert.equal(await r.page.getAttribute('[data-slot="6"]', 'data-typed'), 'FR', 'a small mark says what will be typed'); assert.deepEqual(r.errors, []);
  });
  await t.test('an older host: no phrase picker, English is sent', async st => {
    const r = await rig(st); await r.page.evaluate(() => { delete S.prefs.phraseLang; }); await r.key(2); await r.page.click('[data-slot="6"]'); await sleep(80); assert.deepEqual(r.typed(), ['continue']);
    await r.page.evaluate(() => { delete S.prefs.phraseLang; advanced('keys', 'phrases'); }); assert.equal(await r.page.locator('[data-phrase]').count(), 0);
  });
  await t.test('names set in the host config are shown as written', async st => {
    const r = await rig(st, { saved: 'fr', edit: c => { c.apps[0].label = { zh: '火狐', en: 'Firefox' }; } }); await r.key(2); assert.deepEqual(await r.page.locator('.magicC1>div:first-child .cell').allTextContents(), ['Firefox', say('m.4', 'fr')]);
  });
  await t.test('resetting local settings goes back to English and leaves the phrases on the Mac', async st => {
    const r = await rig(st, { saved: 'zh' }); await r.actions.run({ action: 'prefs.phraseLang', lang: 'es' }); await r.page.click('#gear'); await r.page.click('#advancedPrefs'); await r.page.click('#tab_general'); await r.page.click('#manage'); await r.page.click('[data-arm="wipe"]'); await r.page.click('[data-arm="wipe"]');
    assert.equal((await r.names())[0], 'Agent'); assert.equal(r.actions.prefs.info().phraseLang, 'es');
  });
  await t.test('every panel, sheet and message fits and stays in one language, on every screen', async st => {
    const r = await rig(st); await r.page.evaluate(() => { window.realSend = ws.send; ws.send = () => { }; clearInterval(beat); });
    // The check itself is checked: a text far too long must be reported.
    const bad = [], broken = process.env.NT9_BREAK; if (broken) await r.page.evaluate(k => { TEXT[k][0] = 'Far too long for this button '.repeat(6).trim(); }, broken);
    for (const [w, h] of VIEWS) {
      await r.page.setViewportSize({ width: w, height: h }); await sleep(60);
      for (const l of LOCALES) {
        const found = await r.page.evaluate(l => {
          lang = l; const out = [], other = { ko: /[\u3040-\u30ff\u4e00-\u9fff]/, ja: /[\uac00-\ud7af\u0400-\u04ff]/, ru: /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/, 'zh-CN': /[\u3040-\u30ff\uac00-\ud7af\u0400-\u04ff]/, 'zh-TW': /[\u3040-\u30ff\uac00-\ud7af\u0400-\u04ff]/ }[l] || /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff]/;
          const english = new Set(Object.values(TEXT).map(v => v[0]).filter(s => / /.test(s))), mine = new Set(Object.values(TEXT).map(v => v[LANGS.indexOf(l)]));
          const look = (what, root) => {
            for (const e of root.querySelectorAll('*')) {
              if (e.closest('[data-lang],[data-phrase],svg,style')) continue;
              const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).filter(Boolean), label = e.getAttribute('aria-label');
              for (const s of [...own, label || '']) { if (other.test(s.replace(/Français|Русский|[一-鿿]+(?=）|\))/g, ''))) out.push(what + ' mixed: ' + s); if (l !== 'en' && english.has(s) && !mine.has(s)) out.push(what + ' still English: ' + s); }
            }
            const W = innerWidth, H = innerHeight, upright = matchMedia('(orientation:landscape)').matches;
            // A word split over two lines, or one of our own short texts ending in an ellipsis.
            for (const e of root.querySelectorAll('button,button *,p,h1,strong,b,.vacant')) for (const n of e.childNodes) if (n.nodeType === 3 && !e.closest('[hidden]')) {
              for (const m of n.data.matchAll(/[A-Za-z\u00c0-\u024f\u0400-\u04ff]{2,}/g)) { const q = document.createRange(); q.setStart(n, m.index); q.setEnd(n, m.index + m[0].length); const at = [...q.getClientRects()].filter(r => r.width && r.height).map(r => Math.round(upright ? r.top : r.right)); if (at.some(x => Math.abs(x - at[0]) > 4)) out.push(what + ' word split: ' + m[0]); }
              if (mine.has(n.data.trim()) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis') out.push(what + ' shortened: ' + n.data);
            }
            for (const e of root.querySelectorAll('button,p,h1,strong,b')) { const q = e.getBoundingClientRect(); if (!q.width || e.closest('[hidden]')) continue; if (q.left < -.5 || q.top < -.5 || q.right > W + .5 || q.bottom > H + .5) out.push(what + ' outside: ' + e.textContent.slice(0, 40)); if (e.tagName === 'BUTTON' && !e.matches('.cell,#more') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) out.push(what + ' cut: ' + e.textContent + ' ' + e.scrollWidth + '>' + e.clientWidth + ' ' + e.scrollHeight + '>' + e.clientHeight); }
          };
          const over = what => { const s = document.querySelector('#sheet'); if (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) out.push(what + ` sheet ${s.scrollWidth}x${s.scrollHeight} > ${s.clientWidth}x${s.clientHeight}`); };
          closeSheet(); units = null;
          for (const [m, d] of [['agent', ''], ['magic', ''], ['ws', ''], ['del', ''], ['pad', ''], ['pad', 'browser'], ['pad', 'editor'], ['dict', '']]) { mode = m; deck = d; dictNote = t('dict.started'); render(); look(m + d, document.querySelector('#app')); for (const c of document.querySelectorAll('.key span,.cell span,.act,#mode,#pad,#laneHint,#timer')) if (c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'inline') out.push(m + d + ' cut: ' + c.textContent); }
          mode = 'agent'; deck = ''; allOf = 'codex'; render(); look('all', document.querySelector('#app')); allOf = null; render();
          const sheets = { pair: () => sheetPair(), insecure: () => sheetPair(t('pair.insecure')), check: () => sheetCheck('123456'), welcome: () => sheetWelcome(false), phone: () => sheetWelcome(true), taken: sheetTaken, connections: () => connections(), usb: () => connections(t('usb.lost')), settings: sheetSettings, lanes: () => laneSettings(), ble: () => { btDevice = {}; bleLost({ stage: 'pair' }); parked = false; live = true; render(); } };
          for (const c of ['sound', 'link', 'cursor', 'keys', 'general']) sheets[c] = () => advanced(c);
          Object.assign(sheets, { phrases: () => advanced('keys', 'phrases'), browser: () => { availableApps = ['safari', 'chrome', 'firefox', 'edge']; advanced('keys', '1'); }, manage: () => { armed = 'wipe'; advanced('general', 'manage'); } });
          for (const [n, f] of Object.entries(sheets)) { f(); for (let i = 0; i < 4; i++) { over(n); look(n, document.querySelector('#sheet')); const next = document.querySelector('#sheet [data-turn][data-by="1"]'); if (!next) break; next.click(); } }
          closeSheet(); return out;
        }, l);
        bad.push(...found.map(x => `${w}x${h} ${l} ${x}`));
        if (SHOTS && name === 'chromium') for (const [n, code] of [['agent', 'closeSheet();mode="agent";render()'], ['magic', 'mode="magic";render()'], ['ws', 'mode="ws";render()'], ['editor', 'mode="pad";deck="editor";render()'], ['welcome', 'deck="";sheetWelcome(false)'], ['settings', 'sheetSettings()'], ['general', 'advanced("general")'], ['phrases', 'advanced("keys","phrases")']]) { await r.page.evaluate(code); await r.page.screenshot({ path: path.join(SHOTS, `${w}-${l}-${n}.png`) }); }
      }
    }
    assert.deepEqual([...new Set(bad)], []); assert.deepEqual(r.errors, []);
  });
  if (name === 'chromium') await t.test('the chosen language opens without a network', async st => {
    const r = await rig(st, { saved: 'ru' }); await r.page.waitForFunction(() => offlineUI, null, { timeout: 20000 }); await r.ctx.setOffline(true); await r.page.reload({ waitUntil: 'domcontentloaded' }); await r.page.waitForSelector('#gear');
    assert.deepEqual(await r.names(), ['key.agent', 'key.ws', 'key.magic', 'key.del', 'key.dict'].map(k => say(k, 'ru'))); await r.page.click('#gear'); assert.match(await r.page.textContent('.prefs header strong'), new RegExp(say('settings', 'ru')));
  });
});
