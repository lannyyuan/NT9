// Real helper against a window this script owns. Key events go only to that process and only while it is in front.
// Not touched: screen lock, desktops, clipboard, pointer, any other app's content.
import { execFileSync, spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { ROOT, ensureStateDir } from '../../server/config.mjs';
import { Helper, buildHelper } from '../../server/helper.mjs';

const dir = ensureStateDir(), app = path.join(dir, 'testbed', 'NT9Testbed.app', 'Contents'), bin = path.join(app, 'MacOS', 'NT9Testbed'), ID = 'local.nt9.testbed';
fs.mkdirSync(path.dirname(bin), { recursive: true });
fs.writeFileSync(path.join(app, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${ID}</string><key>CFBundleExecutable</key><string>NT9Testbed</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`);
const src = path.join(ROOT, 'native', 'testbed.swift');
if (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs) execFileSync('/usr/bin/swiftc', ['-swift-version', '5', '-module-cache-path', path.join(dir, 'mc'), src, '-o', bin], { stdio: ['ignore', 'ignore', 'inherit'] });
const helperBin = buildHelper(dir, console.log);

const bed = spawn(bin, { stdio: ['pipe', 'pipe', 'ignore'] }), lines = [], waiting = [];
readline.createInterface({ input: bed.stdout }).on('line', l => { const m = JSON.parse(l); if (m.submitted !== undefined) { submitted.push(m.submitted); return; } waiting.length ? waiting.shift()(m) : lines.push(m); });
const submitted = [], read = () => lines.length ? Promise.resolve(lines.shift()) : new Promise(r => waiting.push(r));
const ask = s => { bed.stdin.write(s + '\n'); return read(); }, sleep = ms => new Promise(r => setTimeout(r, ms));
const { pid } = await read();
const start = args => new Promise(r => { const h = new Helper(helperBin, args); h.on('event', e => e === 'up' && r(h)); h.start(); });
const h = await start(['--only-pid', String(pid)]);
const phrase = (over = {}) => h.call('phrase', { text: '继续', allowed: [ID], terminals: [], submit: 'return', ...over });
const del = (unit, terminals = []) => h.call('del', { unit, terminals });
let ok = 0, bad = 0;
const check = async (name, fn) => { try { await fn(); ok++; console.log('✔', name); } catch (e) { bad++; console.log('✖', name, '\n   ', e.message.split('\n').slice(0, 8).join('\n    ')); } };
const focus = async (f, text = '') => { await ask(`focus|${f}|${text}`); await sleep(120); }, get = async f => (await ask(`get|${f}`)).text;

try {
  const caps = (await h.call('caps')).detail;
  if (!caps.ax || !caps.post) { console.log('BLOCKED 当前终端没有辅助功能权限，跳过真实按键测试'); process.exitCode = 2; }
  else {
    await ask('front'); await sleep(600);
    const front = (await h.call('front')).detail.bundleId;
    if (front !== ID) { console.log(`BLOCKED 测试窗口没有成为最前窗口（当前 ${front}）`); process.exitCode = 2; }
    else {
      await check('phrase: empty field, inserted, verified, submitted once', async () => { await focus('chat'); const r = await phrase(); assert.equal(r.status, 'confirmed', JSON.stringify(r)); await sleep(100); assert.deepEqual(submitted, ['继续']); });
      await check('phrase: autosubmit off inserts only', async () => { await focus('chat'); const r = await phrase({ submit: undefined }); assert.equal(r.detail?.submitted, false, JSON.stringify(r)); assert.equal(await get('chat'), '继续'); assert.equal(submitted.length, 1); });
      await check('phrase: draft is kept and nothing is sent', async () => { await focus('chat', '草稿'); assert.equal((await phrase()).reason, 'has_draft'); assert.equal(await get('chat'), '草稿'); });
      await check('phrase: app not authorised', async () => { await focus('chat'); assert.equal((await phrase({ allowed: [] })).reason, 'not_authorized'); assert.equal(await get('chat'), ''); });
      await check('phrase: terminal refused even if listed', async () => { await focus('chat'); assert.equal((await phrase({ terminals: [ID] })).reason, 'terminal'); assert.equal(await get('chat'), ''); });
      await check('phrase: placeholder counts as empty', async () => { await focus('field'); const r = await phrase({ submit: undefined }); assert.equal(r.status, 'confirmed', JSON.stringify(r)); assert.equal(await get('field'), '继续'); });
      await check('phrase: password field refused', async () => { await focus('secret'); assert.equal((await phrase()).reason, 'secure_input'); assert.equal(await get('secret'), ''); });
      await check('phrase: no text focus refused', async () => { await focus('button'); assert.equal((await phrase()).reason, 'unknown_focus'); });
      await check('delete: character', async () => { await focus('note', '你好👨‍👩‍👧'); const r = await del('char'); assert.equal(r.status, 'confirmed', JSON.stringify(r)); assert.equal(await get('note'), '你好'); assert.equal(r.detail.units.length, 4); });
      await check('delete: word, sentence, line, all', async () => {
        for (const [u, before, after] of [['word', 'hello brave world', 'hello brave '], ['word', '我喜欢编程', '我喜欢'], ['sentence', '第一句。第二句。', '第一句。'], ['sentence', 'Pi is 3.14 ok. Next one', 'Pi is 3.14 ok.'], ['line', 'one two', ''], ['all', 'abc 中文', '']]) { await focus('note', before); const r = await del(u); assert.equal(r.status, 'confirmed', `${u} ${JSON.stringify(r)}`); assert.equal(await get('note'), after, u); }
      });
      await check('delete: ranges refused in terminals and password fields', async () => { await focus('note', 'abc'); assert.equal((await del('all', [ID])).reason, 'terminal'); assert.equal(await get('note'), 'abc'); await focus('secret'); assert.match((await del('word')).reason, /secure_input/); });
      await check('delete: over 5000 characters is not cleared', async () => { await focus('note', 'a'.repeat(5001)); assert.equal((await del('all')).reason, 'too_large'); });
      await check('web text field: character works, ranges work or are refused untouched', async () => { await focus('web', 'hello world'); const c = await del('char'); assert.match(c.status, /confirmed|dispatched/); await sleep(100); assert.equal(await get('web'), 'hello worl'); const w = await del('word'); await sleep(100); const v = await get('web'); console.log(`    web range delete: ${w.status} ${w.reason ?? ''}`); assert.equal(v, w.status === 'confirmed' ? 'hello ' : 'hello worl'); });
      await check('shortcut: tap, hold and release', async () => { await focus('note'); await ask('keys'); await h.call('hotkey', { key: 'f13' }); await sleep(80); await h.call('hotkey', { key: 'f14', phase: 'down' }); await sleep(80); assert.deepEqual((await ask('keys')).keys, ['down:105', 'up:105', 'down:107']); await h.call('hotkey', { key: 'f14', phase: 'up' }); await sleep(80); assert.deepEqual((await ask('keys')).keys, ['up:107']); });
      await check('service gone: a held shortcut is released', async () => { const g = await start(['--only-pid', String(pid)]); await g.call('hotkey', { key: 'f15', phase: 'down' }); await sleep(60); await ask('keys'); g.stop(); await sleep(200); assert.deepEqual((await ask('keys')).keys, ['up:113']); });
      await check('app switch is confirmed by the real front app', async () => { const r = await h.call('app', { bundleIds: ['com.apple.finder'], launch: false }); assert.equal(r.status, 'confirmed', JSON.stringify(r)); assert.equal((await h.call('front')).detail.bundleId, 'com.apple.finder'); console.log(`    ready in ${r.detail.readyMs} ms`); });
      await check('focus moved away: nothing is typed', async () => { assert.equal((await phrase()).reason, 'target_changed'); assert.equal((await del('char')).reason, 'target_changed'); });
    }
  }
  const dry = await start(['--dry-run']);
  await check('dry run: lock, desktop, pointer and clipboard are refused before any effect', async () => { for (const [c, a] of [['lock'], ['tap'], ['move', { dx: 5, dy: 5 }], ['copy'], ['paste'], ['step', { dir: 1 }]]) assert.equal((await dry.call(c, a)).reason, 'dry_run', c); const w = (await dry.call('caps')).detail.workspace; const other = w.direct.findIndex((d, i) => d && i + 1 !== w.current) + 1; if (other) assert.equal((await dry.call('goto', { n: other })).reason, 'dry_run'); if (w.current) assert.equal((await dry.call('goto', { n: w.current })).status, 'confirmed'); });
  await check('missing apps and stopped agents are refused', async () => { assert.equal((await dry.call('app', { bundleIds: ['nope.nope'] })).reason, 'not_installed'); });
  await check('QR code is produced locally', async () => { const r = (await dry.call('qr', { text: 'http://localhost:9909/#p=ABCD2345' })).detail?.rows; assert(r && r.length === r[0].length && r.length >= 25); });
  dry.stop();
} finally { h.stop(); bed.stdin.write('quit\n'); setTimeout(() => bed.kill(), 500); }
console.log(`${ok} passed, ${bad} failed`); if (bad) process.exitCode = 1;
