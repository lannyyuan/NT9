// Host configuration: defaults in the repo, the owner's copy in the state directory.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// A packaged Mac ships its own Node and helpers. The state directory stays
// independent of the application so upgrading it preserves paired devices.
export const MAC_RUNTIME = process.platform === 'darwin' && fs.existsSync(path.join(ROOT, 'runtime', 'node'))
  ? path.join(ROOT, 'runtime') : null;
export const stateDir = () => process.env.NT9_HOME || path.join(ROOT, '.nt9');
export const DEFAULT_CONFIG = path.join(ROOT, 'config', 'default.json');

export function ensureStateDir(dir = stateDir()) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  return dir;
}

const str = (v, max = 80) => typeof v === 'string' && v.length > 0 && v.length <= max;
const strs = v => Array.isArray(v) && v.every(x => str(x, 200));
const SESSION = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TERMINALS = ['com.apple.Terminal', 'com.googlecode.iterm2'];
const DICTATE = [null, 'toggle', 'startstop', 'hold', 'dual'];

/** Returns a list of problems in plain words; empty means valid. */
export function validate(c) {
  const bad = [];
  const need = (ok, msg) => { if (!ok) bad.push(msg); };
  if (!c || typeof c !== 'object') return ['配置不是 JSON 对象'];
  need(c.piDesktopBundleId === undefined || (str(c.piDesktopBundleId, 160) && /^[a-zA-Z0-9-]+(?:[.][a-zA-Z0-9-]+)+$/.test(c.piDesktopBundleId)), 'Pi Desktop bundle ID 无效');
  need(c.version === 1, 'version 必须是 1');
  need(typeof c.autoSubmit === 'boolean', 'autoSubmit 必须是 true 或 false');
  need(c.agentView === undefined || ['recall', 'slots'].includes(c.agentView), 'agentView 必须是 recall 或 slots');
  need(typeof c.hostName === 'string', 'hostName 必须是字符串');
  for (const k of ['lockMs', 'longMs', 'doubleMs', 'quickDeleteMs']) need(Number.isFinite(c.timing?.[k]) && c.timing[k] >= 100 && c.timing[k] <= 10000, `timing.${k} 必须在 100 到 10000 之间`);
  const slots = (list, lo, hi, name) => {
    if (!Array.isArray(list)) { bad.push(`${name} 必须是数组`); return []; }
    const seen = new Set();
    for (const x of list) {
      need(Number.isInteger(x?.slot) && x.slot >= lo && x.slot <= hi && !seen.has(x.slot), `${name} 的 slot 必须是 ${lo}–${hi} 且不重复`);
      seen.add(x?.slot);
    }
    return list;
  };
  for (const a of slots(c.agents, 1, 9, 'agents')) {
    need(str(a.name), `agents ${a.slot} 缺少 name`);
    need(['app', 'window', 'tmux', 'cli'].includes(a.kind), `agents ${a.slot} 的 kind 必须是 cli、app、window 或 tmux`);
    if (a.kind === 'cli') {
      need(['claude', 'codex', 'pi'].includes(a.cli), `agents ${a.slot} 的 cli 必须是 claude、codex 或 pi`);
      need(['activate', 'launch', 'resume'].includes(a.do), `agents ${a.slot} 的 do 必须是 activate、launch 或 resume`);
      need(a.do !== 'launch' || (str(a.cwd, 300) && /^(~$|~\/|\/)/.test(a.cwd)), `agents ${a.slot} 的 cwd 必须是绝对路径或以 ~/ 开头`);
      need(a.session == null || SESSION.test(a.session), `agents ${a.slot} 的 session 必须是完整的会话 UUID（小写）`);
      need(Object.keys(a).every(k => ['slot', 'name', 'icon', 'kind', 'cli', 'do', 'cwd', 'session'].includes(k)), `agents ${a.slot} 含有不支持的字段，启动参数不可自定义`);
      need(TERMINALS.includes(c.cliTerminal), `cliTerminal 必须是 ${TERMINALS.join(' 或 ')}`);
      continue;
    }
    if (a.kind === 'tmux') need(str(a.target) && !a.target.startsWith('-') && strs(a.command) && a.command.length && str(a.terminal), `agents ${a.slot} 需要 target、command 数组、terminal`);
    else need(str(a.bundleId), `agents ${a.slot} 缺少 bundleId`);
    if (a.kind === 'window') need(str(a.window), `agents ${a.slot} 缺少 window`);
    need(a.phrase === undefined || (a.kind === 'tmux' && a.phrase === 'claude-code'), `agents ${a.slot} 的 phrase 只支持 tmux 上的 claude-code`);
  }
  for (const a of slots(c.apps, 1, 4, 'apps')) need(strs(a.bundleIds) && a.bundleIds.length && str(a.label?.zh) && str(a.label?.en), `apps ${a.slot} 需要 bundleIds 和中英文 label`);
  for (const p of slots(c.phrases, 5, 8, 'phrases')) need(str(p.text, 200) && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(p.text) && str(p.label?.zh) && str(p.label?.en), `phrases ${p.slot} 需要单行 text 和中英文 label`);
  need(Array.isArray(c.phraseApps) && c.phraseApps.every(x => str(x?.bundleId) && str(x?.submit)), 'phraseApps 每项需要 bundleId 和 submit');
  need(strs(c.terminals), 'terminals 必须是字符串数组');
  if (strs(c.terminals) && Array.isArray(c.phraseApps)) for (const x of c.phraseApps) need(!c.terminals.includes(x?.bundleId), `phraseApps 不能包含终端 ${x?.bundleId}`);
  const d = c.dictate;
  need(d && DICTATE.includes(d.mode), 'dictate.mode 必须是 null、toggle、startstop、hold 或 dual');
  if (d?.mode) need(str(d.hotkey), 'dictate.hotkey 未填写');
  if (d?.mode === 'dual') need(d.hotkey === 'rightalt+space' && d.holdHotkey === 'rightcmd', 'dual 需要 rightalt+space 和 rightcmd');
  if (d?.mode === 'startstop') need(str(d.stopHotkey) && d.stopHotkey !== d.hotkey, 'dictate.stopHotkey 必须填写且不同于 hotkey');
  return bad;
}

export const userConfigPath = (dir = stateDir()) => path.join(dir, 'config.json');
export function loadConfig(dir = stateDir()) {
  const file = fs.existsSync(userConfigPath(dir)) ? userConfigPath(dir) : DEFAULT_CONFIG;
  let c;
  try { c = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`无法读取 ${file}：${e.message}`); }
  const bad = validate(c);
  if (bad.length) throw new Error(`${file} 有误：\n  - ${bad.join('\n  - ')}`);
  c.hostName ||= os.hostname().replace(/\.local$/, '');
  return c;
}
