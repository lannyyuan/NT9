// The real command line and helper in dry-run mode: nothing reaches the Mac desktop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, ROOT, stateDir } from '../../server/config.mjs';
import { buildHelper } from '../../server/helper.mjs';
import { Phone } from '../client.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
test('start, pair, act, reload config, revoke, restart, stop', async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'n9')), bin = buildHelper(stateDir()); fs.mkdirSync(path.join(home, 'bin')); fs.copyFileSync(bin, path.join(home, 'bin', path.basename(bin)));
  const env = { ...process.env, NT9_HOME: home, TMUX_TMPDIR: home }, nt9 = (...a) => execFileSync(process.execPath, [path.join(ROOT, 'bin', 'nt9.mjs'), ...a], { env, encoding: 'utf8' });
  let out = '', p; const boot = async () => { out = ''; p = spawn(process.execPath, [path.join(ROOT, 'bin', 'nt9.mjs'), 'start', '--port', '0', '--dry-run'], { env }); p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); for (let i = 0; i < 100 && !/停止\n/.test(out); i++) await sleep(100); };
  t.after(() => p.kill());
  assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'bin', 'nt9.mjs'), 'start', '--lan', '8.8.8.8'], { env, stdio: 'pipe' }), /私网/);
  // The fixed grid: this test must not follow the person's real windows.
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(DEFAULT_CONFIG)), agentView: 'slots' }));
  await boot(); const port = +/127\.0\.0\.1:(\d+)/.exec(out)[1], code = /#p=([A-Z2-9]{8})/.exec(out)[1]; assert.match(out, /█/, 'QR is drawn');
  const gw = { origins: [`http://localhost:${port}`], confirm: () => nt9('confirm') };
  const a = new Phone(gw), id = await a.pair(gw, code), ready = await a.auth(id); assert.equal(ready.state.magic.length, 9); assert(ready.state.workspace.count >= 1);
  assert.equal((await a.do('lock')).reason, 'dry_run'); assert.equal((await a.do('agent.select', { slot: 9 })).reason, 'session_unset'); assert.match((await a.do('agent.select', { slot: 4 })).reason, /^(dry_run|cwd_missing|cli_missing|no_tmux)$/);
  const ms = []; for (let i = 0; i < 100; i++) { const s = performance.now(); await a.do('pad.tap'); ms.push(performance.now() - s); await sleep(85); }
  ms.sort((x, y) => x - y); console.log(`loopback, dry-run round trip through the real helper, n=100: P50 ${ms[49].toFixed(1)} ms, P95 ${ms[94].toFixed(1)} ms. Not a LAN or phone figure.`);
  const f = nt9('config').trim(), c = { ...JSON.parse(fs.readFileSync(DEFAULT_CONFIG)), agentView: 'slots' }; c.phrases[0].text = '好的'; fs.writeFileSync(f, JSON.stringify(c)); assert.equal((await a.next(m => m.type === 'state' && m.state.magic[4].text === '好的')).state.magic[4].text, '好的');
  fs.writeFileSync(f, '{bad'); await sleep(500); assert.match(out, /配置未生效/); fs.writeFileSync(f, JSON.stringify(c));
  assert.match(nt9('report'), /按键到派发回执/); assert(!fs.readFileSync(path.join(home, 'metrics.jsonl'), 'utf8').includes('好的'));
  assert.equal(fs.statSync(path.join(home, 'control.sock')).mode & 0o77, 0); assert(!out.includes(id.device + '.'));
  nt9('stop'); assert.equal((await a.type('bye')).reason, 'shutdown'); await sleep(500); assert.notEqual(p.exitCode, null);
  await boot(); gw.origins = [`http://localhost:${/127\.0\.0\.1:(\d+)/.exec(out)[1]}`]; const b = new Phone(gw); await b.auth(id); assert.match(nt9('revoke', id.device), /1/); assert.equal((await b.type('bye')).reason, 'revoked');
  p.kill('SIGKILL'); await sleep(300); await boot(); assert.match(out, /NT9 已启动/, 'starts again after a crash'); nt9('stop'); await sleep(500); assert(!fs.existsSync(path.join(home, 'control.sock')));
});
test('certificate for a private address: usable leaf, no signing key left behind', () => {
  const ip = Object.values(os.networkInterfaces()).flat().find(i => i.family === 'IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address; if (!ip) return;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'n9')), env = { ...process.env, NT9_HOME: home }; execFileSync(process.execPath, [path.join(ROOT, 'bin', 'nt9.mjs'), 'cert', ip], { env });
  const d = path.join(home, 'tls'); assert.deepEqual(fs.readdirSync(d).sort(), ['cert.pem', 'key.pem', 'nt9-ca.crt']); assert.equal(fs.statSync(path.join(d, 'key.pem')).mode & 0o77, 0); assert.deepEqual(fs.readdirSync(home), ['tls']);
  assert.match(execFileSync('openssl', ['verify', '-CAfile', path.join(d, 'nt9-ca.crt'), '-verify_ip', ip, path.join(d, 'cert.pem')], { encoding: 'utf8' }), /OK/);
});
