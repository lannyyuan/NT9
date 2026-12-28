import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG } from '../../server/config.mjs';
import { Actions, wellFormed } from '../../server/actions.mjs';
import { Preferences } from '../../server/preferences.mjs';
import { FakeHelper } from '../fake-helper.mjs';
import { LOCALES, catalog, page } from '../catalog.mjs';

const SLOTS = [11, 8, 10, 5, 7, 6], tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nt9i-'));
const host = async () => import('../../server/locales.mjs');
function rig(dir = tmp(), ask = async () => null) {
  const h = new FakeHelper(), a = new Actions(JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')), h);
  a.prefs = new Preferences(dir, ask); return { a, h, dir };
}
const typed = async (r, m) => { await r.a.run({ action: 'magic.trigger', ...m }); return r.h.log.at(-1); };

// ---- the text table ----

test('all eleven locales have every text; keys are unique', () => {
  const rows = catalog(); assert(rows.length > 200, String(rows.length));
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length);
  for (const { key, cells } of rows) { assert.equal(cells.length, 11, `${key}: ${cells.length} columns`); cells.forEach((c, i) => assert(c.trim(), `${key} is empty in ${LOCALES[i]}`)); }
});
test('placeholders agree across locales, and no text can break the markup', () => {
  const holes = s => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const { key, cells } of catalog()) cells.forEach((c, i) => { assert.equal(holes(c), holes(cells[0]), `${key} ${LOCALES[i]}`); assert(!/[<>"`\\]|&\w+;/.test(c), `${key} ${LOCALES[i]}: ${c}`); });
});
test('every key the page asks for exists, none is left over, and no text is written inline', () => {
  const code = page.replace(/\/\* i18n:start \*\/[\s\S]*?\/\* i18n:end \*\//, ''), keys = new Set(catalog().map(r => r.key));
  const dynamic = [...code.matchAll(/\bt\([^`)]*`(\w+)\.\$\{/g)].map(m => m[1]); for (const d of ['r', 'bye', 'm', 'op', 'key', 'theme', 'verb', 'short', 'did']) assert(dynamic.includes(d), d);
  const used = new Set([...code.matchAll(/\bt\('([\w.]+)'/g)].map(m => m[1])); for (const k of used) assert(keys.has(k), `missing ${k}`);
  for (const k of keys) assert(used.has(k) || /^(r|bye|m|op|key|theme|verb|short|did)\./.test(k) || code.includes(`'${k}'`), `unused ${k}`);
  const script = code.slice(code.indexOf("'use strict'")).replace(/^\s*\/\/.*$/gm, '').replace(/^const LANGS=.*$/m, '');
  assert.deepEqual(script.match(/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff]+/g) ?? [], []);
});
test('no locale mixes in another language; names and standards are the only exception', () => {
  const NAMES = /\{\w+\}|NT9|Mac|Wi-Fi|USB-C|USB|BLE|Bluetooth|BlackHole 2ch|Doubao|Android|Chrome|Opus|HTTPS|HTTP|localhost|tmux|Pi|UUID|ID|GUI|\by\b/g;
  const script = { han: /[\u4e00-\u9fff]/, kana: /[\u3040-\u30ff]/, hangul: /[\uac00-\ud7af]/, cyrillic: /[\u0400-\u04ff]/, latin: /[A-Za-zÀ-ÿ]/ };
  const allowed = { 'zh-CN': ['han'], 'zh-TW': ['han'], ja: ['han', 'kana'], ko: ['hangul'], ru: ['cyrillic'] };
  const SIMPLIFIED = /[们发过这设连接时间后请应与为开关复闭认确态动还没窗编辑显进达无启识检测试删键盘声语线]/, TW_OK = /[接時間後請應與為開關複認確態動還沒窗編輯顯進達無啟識檢測試刪鍵盤聲語線]/g;
  for (const { key, cells } of catalog()) cells.forEach((c, i) => {
    const l = LOCALES[i], rest = c.replace(NAMES, ''), ok = allowed[l] ?? ['latin'];
    for (const [n, re] of Object.entries(script)) if (!ok.includes(n)) assert(!re.test(rest), `${key} ${l} contains ${n}: ${c}`);
    if (l === 'zh-TW') assert(!SIMPLIFIED.test(rest.replace(TW_OK, '')), `${key} zh-TW looks simplified: ${c}`);
  });
});
test('a sentence left in English is noticed', () => {
  for (const { key, cells } of catalog()) if (cells[0].split(' ').length > 2) cells.slice(1).forEach((c, i) => assert.notEqual(c, cells[0], `${key} ${LOCALES[i + 1]}`));
});

// ---- phrases on the host ----

test('phrase language: English by default, saved on the host, broken files fall back', async () => {
  const r = rig(); assert.equal((await r.a.state()).prefs.phraseLang, 'en');
  const set = lang => r.a.run({ action: 'prefs.phraseLang', lang });
  for (const lang of LOCALES) { assert(wellFormed({ action: 'prefs.phraseLang', lang }), lang); const x = await set(lang); assert.equal(x.status, 'confirmed'); assert.equal(x.detail.prefs.phraseLang, lang); assert.equal(new Preferences(r.dir).info().phraseLang, lang); }
  const f = path.join(r.dir, 'panel-settings.json');
  for (const bad of ['xx', 7, null, '__proto__', { a: 1 }]) { fs.writeFileSync(f, JSON.stringify({ phraseLang: bad })); assert.equal(new Preferences(r.dir).info().phraseLang, 'en'); }
  fs.writeFileSync(f, JSON.stringify({ phraseLang: 'zh' })); assert.equal(new Preferences(r.dir).info().phraseLang, 'zh-CN', 'the short name means simplified');
});
test('all 66 phrases are typed literally: one line, never submitted', async () => {
  const r = rig(), all = {};
  for (const lang of LOCALES) for (const slot of SLOTS) { const m = { slot, lang }; assert(wellFormed({ action: 'magic.trigger', ...m })); const x = await typed(r, m); assert.deepEqual(Object.keys(x).sort(), ['cmd', 'text']); assert.equal(x.cmd, 'phrase'); assert(x.text.trim() && x.text.length <= 80 && !/[\u0000-\u001f]/.test(x.text)); (all[lang] ??= []).push(x.text); }
  assert.deepEqual(all.en, ['fix & test', 'progress', 'ack', 'agree', 'review', 'continue'], 'C1 order and English wording');
  assert.deepEqual(all['zh-CN'], ['修测', '进度', '收到', '同意', '复查', '继续']);
  const v05 = { 'zh-TW': ['同意', '繼續'], ja: ['同意します', '続けて'], ko: ['동의합니다', '계속해 주세요'], fr: ["D'accord", 'Continuez'], de: ['Einverstanden', 'Weiter'], es: ['De acuerdo', 'Continúa'], pt: ['De acordo', 'Continue'], it: ["D'accordo", 'Continua'], ru: ['Согласен', 'Продолжай'] };
  for (const [l, [yes, go]] of Object.entries(v05)) assert.deepEqual([all[l][3], all[l][5]], [yes, go], `v0.5 table, ${l}`);
  assert(!r.h.log.some(x => ['hotkey', 'front', 'key'].includes(x.cmd)));
});
test('old phones: zh and en keep working, with or without the language', async () => {
  const r = rig(); await r.a.run({ action: 'prefs.phraseLang', lang: 'fr' });
  assert.equal((await typed(r, { slot: 6, lang: 'zh' })).text, '继续'); assert.equal((await typed(r, { slot: 6, lang: 'en' })).text, 'continue'); assert.equal((await typed(r, { slot: 6 })).text, '继续', 'the oldest page sends no language');
  const s = await r.a.state(); for (const m of s.magic) assert(m.label.zh && m.label.en);
});
test('phrases edited before this version stay; each locale keeps its own edits', async () => {
  const dir = tmp(), f = path.join(dir, 'panel-settings.json'); fs.writeFileSync(f, JSON.stringify({ app1: 'chrome', zh6: '接着做', en6: 'go on' }));
  let answer = 'まだ続けて'; const r = rig(dir, async () => answer);
  assert.equal((await typed(r, { slot: 6, lang: 'zh-CN' })).text, '接着做'); assert.equal((await typed(r, { slot: 6, lang: 'zh' })).text, '接着做'); assert.equal((await typed(r, { slot: 6, lang: 'en' })).text, 'go on');
  assert.equal((await typed(r, { slot: 6, lang: 'zh-TW' })).text, '繼續', 'traditional does not take the simplified edit');
  assert.equal((await r.a.run({ action: 'prefs.edit', slot: 6, lang: 'ja', ui: 'fr' })).status, 'confirmed'); assert.equal((await typed(r, { slot: 6, lang: 'ja' })).text, 'まだ続けて');
  answer = '再来'; await r.a.run({ action: 'prefs.edit', slot: 6, lang: 'zh-CN', ui: 'en' });
  assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), { app1: 'chrome', zh6: '再来', en6: 'go on', ja6: 'まだ続けて' }, 'the old key is reused, so going back a version loses nothing');
  assert.deepEqual(r.a.prefs.info().custom.sort(), ['en6', 'ja6', 'zh6']);
  answer = ''; await r.a.run({ action: 'prefs.edit', slot: 6, lang: 'ja', ui: 'en' }); assert.equal((await typed(r, { slot: 6, lang: 'ja' })).text, '続けて');
});
test('the phone can only name a language, never send text', () => {
  const names = ['xx', 'EN', 'zh-HK', 'fr-FR', '', '__proto__', 'constructor', 5, null, ['en']];
  for (const lang of names) for (const m of [{ action: 'magic.trigger', slot: 6 }, { action: 'prefs.edit', slot: 6 }, { action: 'prefs.phraseLang' }]) assert(!wellFormed({ ...m, lang }), JSON.stringify({ ...m, lang }));
  for (const ui of names) assert(!wellFormed({ action: 'prefs.edit', slot: 6, lang: 'en', ui }));
  for (const extra of [{ text: 'x' }, { slot: 6 }, { script: 'x' }]) assert(!wellFormed({ action: 'prefs.phraseLang', lang: 'en', ...extra }));
  assert(!wellFormed({ action: 'prefs.phraseLang' })); assert(!wellFormed({ action: 'prefs.edit', slot: 6, lang: 'ja', ui: 'en', text: 'x' })); assert(!wellFormed({ action: 'magic.trigger', slot: 1, lang: 'fr' }));
});
test('the Mac dialog is in the language of the phone page, for every pair', async () => {
  const { dialog, NATIVE } = await host(); assert.deepEqual(Object.keys(NATIVE), LOCALES);
  const seen = new Set();
  for (const ui of LOCALES) for (const lang of LOCALES) { const d = dialog(ui, lang, 'TEXT'); assert(d.prompt.includes('TEXT') && d.prompt.includes(NATIVE[lang])); assert(d.cancel && d.save && d.cancel !== d.save); if (ui === lang) seen.add(d.prompt.split('\n')[1]); }
  assert.equal(seen.size, 11);
  const asked = [], r = rig(tmp(), async (...x) => { asked.push(x); return null; });
  assert.equal((await r.a.run({ action: 'prefs.edit', slot: 6, lang: 'ru', ui: 'ko' })).reason, 'cancelled'); assert.equal((await r.a.run({ action: 'prefs.edit', slot: 6, lang: 'zh' })).reason, 'cancelled');
  assert.deepEqual(asked, [['Продолжай', dialog('ko', 'ru', 'Продолжай')], ['继续', dialog('zh-CN', 'zh-CN', '继续')]]);
});
