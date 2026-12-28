// Supervised: the real phone page taps the Agent grid; the real assistants open and come to the front.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { ROOT, loadConfig } from '../../server/config.mjs';
import { cleanEnv } from '../../server/cli.mjs';
import { Probe, busy, closeWindows, rememberKeys, service, sleep, tempHome, touched } from './live.mjs';

const home = tempHome(), probe = new Probe(home), start = await probe.read(), why = busy(start);
if (why.length) { console.log('BLOCKED:', why.join(', ')); process.exit(2); }
const base = path.join(ROOT, 'test', 'artifacts', 'tmp', path.basename(home)), order = ['claude', 'codex', 'pi'];
for (const c of [...order, 'codex-home', 'pi-home']) fs.mkdirSync(path.join(base, c), { recursive: true });
execFileSync('git', ['init', '-q', path.join(base, 'codex')]);
fs.writeFileSync(path.join(base, 'codex-home', 'config.toml'), `model = "nt9-test"\nmodel_provider = "nt9test"\ncheck_for_update_on_startup = false\n[model_providers.nt9test]\nname = "NT9 test (closed)"\nbase_url = "http://127.0.0.1:9/v1"\nwire_api = "responses"\n[projects."${path.join(base, 'codex')}"]\ntrust_level = "trusted"\n`);
const socket = `nt9r3p-${process.pid}`, env = { ...cleanEnv(process.env), CODEX_HOME: path.join(base, 'codex-home'), PI_CODING_AGENT_DIR: path.join(base, 'pi-home'), PI_OFFLINE: '1' };
const config = loadConfig(home); config.agentView = 'slots'; for (const a of config.agents) a.cwd = path.join(base, a.cli);
const s = await service(home, config, { socket, env, dir: home }), browser = await chromium.launch(), opened = new Map(); let ok = 0, bad = 0;
const check = (n, p, x = '') => { p ? ok++ : bad++; console.log(`${p ? 'ok  ' : 'FAIL'} ${n}${x && `: ${x}`}`); };
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  s.gw.once('pair_wait', () => setTimeout(() => s.gw.confirm(true), 200));
  await page.goto(`${s.gw.origins[0]}/#p=${s.devices.newCode()}`); await page.click('[data-lang="zh-CN"]'); await page.click('#done'); await page.click('[data-key="0"]');
  const tap = async slot => {
    const n = await probe.read(); if (touched(start, n)) throw new Error('person active: stopped');
    await page.waitForSelector(`.cell[data-slot="${slot}"]:not(.off)`, { timeout: 8000 });
    await page.click(`[data-act="agent.select"][data-slot="${slot}"]`);
    await page.waitForFunction(k => /Mac|已/.test(document.querySelector('#toast').textContent) && !document.querySelector('#toast').hidden && document.querySelector(`.cell.wait[data-slot="${k}"],.cell.sent[data-slot="${k}"]`) === null, slot, { timeout: 40000 });
    const e = await probe.read(); return { text: await page.textContent('#toast'), bad: await page.getAttribute('#toast', 'class'), top: e.windows[0]?.id, front: e.front, own: e.windows[0]?.pid === e.frontPid };
  };
  for (const [i, c] of order.entries()) { const r = await tap(4 + i); opened.set(c, r.top); check(`page: ${c} New`, r.text.startsWith('已新开') && r.front === config.cliTerminal && r.own, `"${r.text}", window ${r.top}`); await sleep(1800); }
  for (const [i, c] of order.entries()) { const r = await tap(1 + i); check(`page: ${c} Switch to`, r.text.startsWith('已切到前台') && r.top === opened.get(c), `"${r.text}", window ${r.top}`); await sleep(1800); }
  await page.screenshot({ path: path.join(ROOT, 'test', 'artifacts', 'r3-agent-live.png') });
} catch (e) { bad++; console.log('STOPPED:', e.message.slice(0, 200)); } finally {
  await browser.close(); try { execFileSync('tmux', ['-L', socket, 'kill-server'], { env, stdio: 'ignore' }); } catch { } await sleep(1200);
  const mine = [...opened.values()].filter(id => !start.windows.some(w => w.id === id)); if (mine.length) console.log(closeWindows(home, mine));
  const end = await probe.read(); if (!touched(start, end)) rememberKeys(end); console.log(`mouse ${touched(start, end, 1e9) ? 'used' : 'untouched'}`); await s.close(); probe.stop();
}
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
