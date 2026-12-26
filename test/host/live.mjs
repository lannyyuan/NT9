// Shared parts of the supervised live tests: a private service, a paired client and the console guard.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { ROOT, loadConfig } from '../../server/config.mjs';
import { Devices } from '../../server/devices.mjs';
import { Helper, buildHelper } from '../../server/helper.mjs';
import { Actions } from '../../server/actions.mjs';
import { Gateway } from '../../server/gateway.mjs';
import { Phone } from '../client.mjs';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const tempHome = () => fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'nt9-live-'));

/** Closes Terminal windows this test opened, by exact window number. */
export function closeWindows(home, ids) {
  const bin = path.join(BUILD(home), 'close');
  if (!fs.existsSync(bin)) execFileSync('/usr/bin/swiftc', ['-swift-version', '5', '-module-cache-path', path.join(BUILD(home), 'mc'), path.join(ROOT, 'native', 'nt9-close-windows.swift'), '-o', bin]);
  return execFileSync(bin, ids.map(String), { encoding: 'utf8' }).trim();
}
/** Compiled programs may be reused between runs: set NT9_BUILD to a scratch folder. */
export const BUILD = home => process.env.NT9_BUILD || home;

export class Probe {
  constructor(home) {
    const bin = path.join(BUILD(home), 'probe');
    if (!fs.existsSync(bin)) execFileSync('/usr/bin/swiftc', ['-swift-version', '5', '-O', '-module-cache-path', path.join(BUILD(home), 'mc'), path.join(ROOT, 'native', 'nt9-probe.swift'), '-o', bin]);
    this.p = spawn(bin, [], { stdio: ['pipe', 'pipe', 'ignore'] }); this.q = [];
    readline.createInterface({ input: this.p.stdout }).on('line', l => this.q.shift()?.(JSON.parse(l)));
  }
  read() { return new Promise(r => { this.q.push(r); this.p.stdin.write('\n'); }); }
  stop() { this.p.stdin.end(); }
}
const OWN = path.join(os.tmpdir(), 'nt9-live-own-keys');
/** Call at the end of a run in which nobody else touched the console. */
export const rememberKeys = s => fs.writeFileSync(OWN, String(s.count.key));
/** Reasons not to touch the console now; empty means it is idle. */
export function busy(s, minIdle = 300) {
  // Keys sent by the previous live run are not the person: ignore them while the total has not moved since.
  const idle = { ...s.idle }; try { if (fs.readFileSync(OWN, 'utf8') === String(s.count.key)) delete idle.key; } catch { }
  const least = Math.min(...Object.values(idle));
  return [s.locked && 'locked', !s.onConsole && 'not on console', s.displayAsleep && 'display asleep', s.secureInput && 'password entry', !s.normalSpace && 'full-screen space', least < minIdle && `input ${Math.round(least)} s ago`].filter(Boolean);
}
/** The person did something since `a`. Keys may rise by the presses the test itself sent. */
export const touched = (a, b, ownKeys = 0) => b.locked || ['move', 'drag', 'left', 'right', 'scroll'].some(k => b.count[k] !== a.count[k]) || b.count.key - a.count.key > ownKeys;

export async function service(home, config, extra = {}) {
  const helper = new Helper(buildHelper(BUILD(home)), []);
  await new Promise(r => { helper.on('event', e => e === 'up' && r()); helper.start(); });
  const devices = new Devices(home), actions = new Actions(config, helper, undefined, extra);
  const gw = new Gateway({ config, devices, actions });
  await gw.listen(0); helper.on('event', () => gw.refresh());
  const phone = new Phone(gw), ready = await phone.auth(await phone.pair(gw, devices.newCode()));
  const beat = setInterval(() => phone.send({ type: 'ping', t: Date.now() }), 5000); // as the page does
  return { helper, devices, actions, gw, phone, ready, async close() { clearInterval(beat); await gw.close(); helper.stop(); } };
}
export { loadConfig };
