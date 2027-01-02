#!/usr/bin/env node
import {m4USB} from '../server/m4-usb.mjs';
import {hostKeys} from '../server/host-keys.mjs';
import { enablePairHelp } from '../server/ble-assist.mjs';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync, spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { DEFAULT_CONFIG, MAC_RUNTIME, ensureStateDir, loadConfig, userConfigPath } from '../server/config.mjs';
import { Devices, PAIR_TTL } from '../server/devices.mjs';
import { Helper, buildHelper } from '../server/helper.mjs';
import { Actions } from '../server/actions.mjs';
import { Cli, CLIS } from '../server/cli.mjs';
import { startBLE } from '../server/ble.mjs';
import { buildMic } from '../server/mic.mjs';
import { Gateway } from '../server/gateway.mjs';
import { Metrics, report } from '../server/metrics.mjs';

const HELP = `用法：node bin/nt9.mjs <命令>
  start [--setup-usb] [--usb] [--ble] [--port 9909] [--lan <本机私网 IP>] [--dry-run]   启动服务，默认只监听本机
  pair              生成新的配对码
  confirm | deny    回应正在等待的配对
  status            查看状态
  revoke <id|all>   撤销配对并立即断开
  stop              停止服务
  config            生成并显示可编辑的配置文件，保存后自动生效
  doctor            检查权限、桌面、应用与配置
  cert <私网 IP>    生成局域网 HTTPS 证书。不会安装证书，也不改系统信任
  sessions          列出 NT9 启动的命令行助手：进程、pane、完整会话编号、目录
  report            试用统计
演练：--dry-run 会完成全部检查，但 Mac 不执行任何动作。`;

const { values: opt, positionals: [cmd = 'help', arg] } = parseArgs({ allowPositionals: true, options: { 'setup-usb':{type:'boolean'}, usb:{type:'boolean'}, ble:{type:'boolean'}, port: { type: 'string', default: '9909' }, lan: { type: 'string' }, 'dry-run': { type: 'boolean', default: false } } });
if(opt['setup-usb']){ if(!opt.lan)throw Error('--setup-usb needs --lan'); opt.usb=true; }
const dir = ensureStateDir(), sock = path.join(dir, 'control.sock'), say = (...a) => console.log(...a);
const die = msg => { console.error(msg); process.exit(1); };

/** The control socket sits in a directory only this user can open. */
const control = body => new Promise((ok, no) => {
  const s = net.connect(sock); let buf = '';
  s.on('connect', () => s.end(JSON.stringify(body) + '\n')).on('data', d => buf += d).on('end', () => ok(JSON.parse(buf))).on('error', no);
});
const isPrivate = ip => net.isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const ownPrivate = ip => { if (!isPrivate(ip ?? '') || !Object.values(os.networkInterfaces()).flat().some(i => i.address === ip)) die(`${ip ?? '(空)'} 不是这台 Mac 当前的私网 IPv4 地址。`); return ip; };
const tlsPath = f => path.join(dir, 'tls', f);

async function start() {
  if (await control({ cmd: 'status' }).then(() => true, () => false)) die('NT9 已在运行。先执行：node bin/nt9.mjs stop');
  const port = Number(opt.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) die('端口无效。');
  let tls, address = '127.0.0.1';
  if (opt.lan) {
    address = ownPrivate(opt.lan);
    if (!fs.existsSync(tlsPath('cert.pem'))) die(`局域网模式必须使用 HTTPS。先执行：node bin/nt9.mjs cert ${address}\n然后按 README 在手机上信任证书。`);
    tls = { cert: fs.readFileSync(tlsPath('cert.pem')), key: fs.readFileSync(tlsPath('key.pem')) };
  }
  let config; try { config = loadConfig(dir); } catch (e) { die(e.message); }
  let bin; try { bin = buildHelper(dir, say); } catch (e) { die(`辅助进程编译失败，需要 Xcode 命令行工具：xcode-select --install\n${String(e.stderr ?? e.message).slice(0, 800)}`); }
  const helper = new Helper(bin, opt['dry-run'] ? ['--dry-run'] : []);
  const up = new Promise(r => { const t = setTimeout(r, 5000); helper.on('event', e => { if (e === 'up') { clearTimeout(t); r(); } }); });
  helper.start(); await up;
  const devices = new Devices(dir), actions = new Actions(config, helper, undefined, { dir }, { file: path.join(dir, 'recall.json') });
  const keys=hostKeys('mac');
  actions.dictationKeys=()=>actions.config.dictate.mode==='dual'?keys(actions.config.dictate):actions.config.dictate;
  actions.dictationKeys();
  const gw = new Gateway({ settingsWrite:!opt['dry-run'], config, devices, actions, micBin:opt['dry-run']?null:buildMic(dir), metrics: new Metrics(dir), tls });
  try { await gw.listen(port, address); } catch (e) { helper.stop(); die(e.code === 'EADDRINUSE' ? `端口 ${port} 已被占用。换一个：--port 9910` : e.message); }
  if(opt.usb) {
    try {await gw.enableUSB(); say('USB-C · http://localhost:'+gw.port+' · adb reverse tcp:'+gw.port+' tcp:'+gw.port)}
    catch(e){await gw.close();helper.stop();die('USB loopback: '+e.message)}
  }
  const stopM4=opt.usb && !opt["dry-run"] && m4USB(gw,say);
  if(opt.usb && opt.ble && !stopM4)enablePairHelp(gw,say);
  const ble=opt.ble?startBLE(gw,dir,say):null;
  helper.on('event', e => { if (e === 'up') actions.recall.mac.watch(); if (e !== 'focus') gw.refresh(); actions.recall.poke(); });
  actions.recall.start();

  const url = opt.lan ? gw.origins[0] : `http://localhost:${gw.port}`;
  async function pairing() {
    if (gw.waiting) return { error: '正在等待配对确认。' };
    const code = devices.newCode(), link = `${url}/#p=${code}`;
    const rows = (await helper.call('qr', { text: link })).detail?.rows;
    if (rows && process.stdout.isTTY) {
      const w = rows[0].length, all = [' '.repeat(w), ...rows, ' '.repeat(w)].map(r => ` ${r} `), dark = (y, x) => all[y]?.[x] === '1';
      let art = '';
      for (let y = 0; y < all.length; y += 2) { for (let x = 0; x < all[0].length; x++) art += dark(y, x) ? (dark(y + 1, x) ? ' ' : '▄') : dark(y + 1, x) ? '▀' : '█'; art += '\n'; }
      say(`\n${art}`);
    }
    if (process.stdout.isTTY) say(`配对地址  ${link}\n配对码    ${code}（${PAIR_TTL / 1000} 秒内有效，只能用一次）`);
    return { link, code };
  }
  // The AppKit helper owns exactly one code window. Its UUID never crosses
  // the phone link. Closing an old window cannot cancel or confirm a new one.
  const pairingWindow = ({ cmd, window }) => {
    if (cmd === 'pair-window') {
      if (gw.waiting) return { error: '正在等待配对确认。' };
      devices.newCode({ allowBLE: !!ble });
      const { value, window: id, expires, allowBLE } = devices.code;
      return { code: value, window: id, expires, allowBLE };
    }
    if (!window) return { ok: false };
    if (cmd === 'cancel-window' && window === devices.code?.window) {
      devices.code = null;
      return { ok: true };
    }
    if (window !== gw.waiting?.window) return { ok: false };
    const approve = cmd === 'confirm-window';
    const ok = gw.confirm(approve);
    return { ok, device: ok && approve ? devices.list.at(-1).id : undefined };
  };
  const status = () => ({
    build:13.3, revision:stopM4?"13.3.5-M4":"13.3-unified", phoneMic:gw.audio?.stats?.()??null, url, usb:!!opt.usb, bluetooth:ble?.status??'off',
    transport:gw.active?.ws.transport??(gw.active?(gw.active.returning||gw.active.origin.startsWith('https:')?'lan':'loopback'):null),
    lan: !!opt.lan, dryRun: opt['dry-run'], dictate:actions.dictationKeys(),
    active: gw.active?.device?.name ?? null, activeId: gw.active?.device?.id ?? null,
    pairWindow: devices.code?.expires > Date.now() ? devices.code.window : null,
    waiting: gw.waiting && { name: gw.waiting.name, check: gw.waiting.check, window:gw.waiting.window },
    devices: devices.list.map(({ id, name, paired }) => ({ id, name, paired }))
  });
  const show = s => { say(`地址 ${s.url}${s.dryRun ? '（演练模式）' : ''}\n当前连接：${s.active ?? '无'}`); if (s.waiting) say(`等待确认：${s.waiting.name}，核对数字 ${s.waiting.check}`); for (const d of s.devices) say(`  已配对 ${d.id}  ${d.name}  ${d.paired}`); };
  let stopping = false;
  async function stop() { if (stopping) return; stopping = true; say('正在停止…'); if(stopM4)stopM4(); ble?.stop(); await gw.close(); await gw.audio?.drain?.(); helper.stop(); ctl.close(); fs.rmSync(sock, { force: true }); setTimeout(() => process.exit(0), 150); }

  fs.rmSync(sock, { force: true });
  const ctl = net.createServer({ allowHalfOpen: true }, s => {
    let buf = '';
    s.on('error', () => {}).on('data', d => { buf += d; if (buf.length > 1000) s.destroy(); }).on('end', async () => {
      let m; try { m = JSON.parse(buf); } catch { return s.destroy(); }
      const r = ['pair-window','confirm-window','cancel-window'].includes(m.cmd) ? pairingWindow(m)
        : m.cmd === 'status' ? status() : m.cmd === 'pair' ? await pairing()
        : m.cmd === 'confirm-usb' ? {ok:!!(opt.usb && m.check && gw.waiting?.c.ws.transport !== 'ble' && gw.waiting?.check===m.check && gw.confirm(true))}
        : m.cmd === 'confirm' ? { ok: gw.confirm(true) } : m.cmd === 'deny' ? { ok: gw.confirm(false) }
        : m.cmd === 'revoke' ? { revoked: gw.revoke(String(m.id)) } : m.cmd === 'stop' ? { ok: true } : { error: '未知命令' };
      s.end(JSON.stringify(r)); if (m.cmd === 'stop') stop();
    });
  }).listen(sock, () => fs.chmodSync(sock, 0o600));

  gw.on('pair_wait', w => process.stdout.isTTY ? say(`\n设备“${w.name}”请求配对。核对手机上的数字：${w.check}\n一致请输入 y，否则输入 n：`) : say('正在等待本机确认配对。'));
  gw.on('pair_gone', () => say('配对请求已取消。'));
  gw.on('paired', d => say(`已配对：${d.name}（${d.id}）`));
  gw.on('online', d => say(`已连接：${d.name}`)); gw.on('offline', d => say(`已断开：${d.name}`));
  gw.on('fault', e => say(`内部错误：${e.message}`));
  // Editors replace files, so watch the directory rather than the file.
  let t; fs.watch(dir, (_, f) => { if (f !== 'config.json') return; clearTimeout(t); t = setTimeout(async () => { try { const next = loadConfig(dir); await actions.linkLost(); if (JSON.stringify(next.dictate) !== JSON.stringify(actions.config.dictate)) actions.talk = { on: false, momentary: false }; gw.config = actions.config = next; gw.refresh(); say('配置已更新。'); } catch (e) { say(`配置未生效，继续使用旧配置。\n${e.message}`); } }, 150); });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, stop);

  say(`NT9 已启动${opt['dry-run'] ? '（演练模式，Mac 不执行动作）' : ''}\n监听 ${gw.hosts.join('、')}`);
  if (!opt.lan) say('仅本机可访问。手机接入方式见 README。');
  if (!helper.up) say('辅助进程未就绪，动作暂不可用。运行 doctor 查看原因。');
  if (devices.list.length) say(`已配对 ${devices.list.length} 台设备，可直接连接。`);
  else if (MAC_RUNTIME) say('首次配对请使用 NT9 配对窗口，或运行 03-Pair.command。');
  else await pairing();
  say('\n命令：p 新配对码，y/n 回应配对，s 状态，r 撤销全部，q 停止');
  if(opt['setup-usb']){
    const setup=spawn(process.execPath,[path.join(path.dirname(process.argv[1]),'setup-usb.mjs')],{stdio:['ignore','inherit','inherit']});
    setup.on('exit',code=>say(code===0?'USB setup complete':'USB setup incomplete'));
  }
  if (process.stdin.isTTY) readline.createInterface({ input: process.stdin }).on('line', l => {
    const k = l.trim().toLowerCase();
    if (k === 'p') pairing(); else if (k === 's') show(status()); else if (k === 'q') stop();
    else if (k === 'y' || k === 'n') { if (!gw.confirm(k === 'y')) say('没有等待确认的设备。'); }
    else if (k === 'r') say(`已撤销 ${gw.revoke('all').length} 台设备。`);
  });
}

function cert() {
  const ip = ownPrivate(arg), work = fs.mkdtempSync(path.join(dir, 'ca-')), f = n => path.join(work, n);
  const ssl = (...a) => execFileSync('openssl', a, { cwd: work, stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    // The signing key is discarded, so the authority the phone trusts can never sign anything else.
    fs.writeFileSync(f('ca.cnf'), `[req]\ndistinguished_name=dn\nprompt=no\nx509_extensions=v3\n[dn]\nCN=NT9 Local ${ip}\n[v3]\nbasicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n`);
    fs.writeFileSync(f('leaf.cnf'), `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:${ip}\nauthorityKeyIdentifier=keyid\n`);
    ssl('req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-sha256', '-days', '397', '-config', 'ca.cnf', '-keyout', 'ca.key', '-out', 'ca.pem');
    ssl('req', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-config', 'ca.cnf', '-subj', `/CN=${ip}`, '-keyout', 'key.pem', '-out', 'leaf.csr');
    ssl('x509', '-req', '-in', 'leaf.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-sha256', '-days', '396', '-extfile', 'leaf.cnf', '-out', 'cert.pem');
    fs.mkdirSync(path.join(dir, 'tls'), { recursive: true, mode: 0o700 });
    for (const n of ['cert.pem', 'key.pem']) { fs.copyFileSync(f(n), tlsPath(n)); fs.chmodSync(tlsPath(n), 0o600); }
    fs.copyFileSync(f('ca.pem'), tlsPath('nt9-ca.crt'));
  } catch (e) { die(`证书生成失败：${e.stderr ?? e.message}`); } finally { fs.rmSync(work, { recursive: true, force: true }); }
  say(`证书已生成，397 天内有效，只适用于 ${ip}。\n需要手机信任的文件：${tlsPath('nt9-ca.crt')}\n把它传到手机并手动安装，步骤见 README。IP 变化后需重新生成。`);
}

async function doctor() {
  let config; try { config = loadConfig(dir); say('配置：有效'); } catch (e) { say(e.message); config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')); }
  const helper = new Helper(buildHelper(dir, say), ['--dry-run']);
  await new Promise(r => { const t = setTimeout(r, 5000); helper.on('event', e => { if (e === 'up') { clearTimeout(t); r(); } }); helper.start(); });
  const caps = (await helper.call('caps')).detail;
  if (!caps) { helper.stop(); die('辅助进程没有启动。'); }
  const yes = (b, fix) => b ? '可用' : `不可用。${fix}`;
  const fix = '打开 系统设置 > 隐私与安全性 > 辅助功能，允许当前终端应用，然后重启 NT9';
  say(`辅助功能：${yes(caps.ax, fix)}\n发送按键：${yes(caps.post, fix)}`);
  const w = caps.workspace, on = w.direct.flatMap((d, i) => d ? [i + 1] : []);
  say(`桌面：${w.count || '读不到数量'}，当前 ${w.current ?? '无法确认'}，可直达 ${on.join(' ') || '无'}，左右切换${w.step ? '可用' : '不可用'}`);
  if (w.count > on.length) say('  其余桌面需在 系统设置 > 键盘 > 键盘快捷键 > 调度中心 中启用“切换到桌面 N”');
  const st = await new Actions(config, helper).state();
  for (const a of st.agents) say(`Agent ${a.slot}：${a.name}${a.do ? { activate: ' 切换', launch: ' 新开', resume: ' 恢复' }[a.do] : '（桌面应用或窗口）'} → ${a.target || '无'}，${a.enabled ? '可用' : a.reason}`);
  for (const f of st.fresh ?? []) say(`Agent：${CLIS[f.cli].title}，${f.reason ?? `可用，新开目录 ${f.folder}`}`);
  if (st.recall) say(caps.ax ? 'Agent Recall：可记录与切换位置' : 'Agent Recall：没有辅助功能权限，无法确认焦点，不会记录');
  for (const m of st.magic) if (m.kind === 'app') say(`Magic ${m.slot}：${m.label.zh}，${m.enabled ? '可用' : m.reason}`);
  const targets = [...config.phraseApps.map(a => a.bundleId), ...config.agents.filter(a => a.phrase).map(a => a.target)];
  say(`短语授权目标：${targets.join('、') || '无，短语只显示预览'}`);
  const d = config.dictate.mode==='dual'?hostKeys('mac')(config.dictate):config.dictate; let hot = '未配置';
  if (d.mode) { hot = d.mode; for (const k of [d.hotkey, d.stopHotkey, d.holdHotkey].filter(Boolean)) hot += ` ${k}${(await helper.call('hotkeyValid', { key: k })).detail?.valid ? '' : '（写法无效）'}`; }
  say(`Dictate：${hot}`);
  helper.stop();
}

async function remote(body, print) { try { print(await control(body)); } catch { die('NT9 没有在运行。'); } }
const commands = {
  start, cert, doctor,
  help: () => say(HELP),
  report: () => say(report(dir)),
  sessions: async () => { const l = await new Cli({ dir }).list(); say(l.length ? l.map(x => `${CLIS[x.cli].title}  pid ${x.pid}  pane ${x.pane}  ${x.session ?? '（空白会话，尚未保存）'}  ${x.cwd}`).join('\n') : '没有由 NT9 启动的命令行助手。'); },
  config: () => { const f = userConfigPath(dir); if (!fs.existsSync(f)) fs.copyFileSync(DEFAULT_CONFIG, f, fs.constants.COPYFILE_EXCL); say(f); },
  status: () => remote({ cmd: 'status' }, s => say(JSON.stringify(s, null, 2))),
  pair: () => remote({ cmd: 'pair' }, r => { if(r.error)die(r.error);say(r.link) }),
  'pair-window': () => remote({cmd}, r => say(JSON.stringify(r))),
  'confirm-window': () => remote({cmd,window:arg}, r => say(JSON.stringify(r))),
  'cancel-window': () => remote({cmd,window:arg}, r => say(JSON.stringify(r))),
  'confirm-usb': () => remote({cmd:'confirm-usb', check:arg}, r=>{if(!r.ok)die('USB check expired')}),
  confirm: () => remote({ cmd: 'confirm' }, r => say(r.ok ? '已确认。' : '没有等待确认的设备。')),
  deny: () => remote({ cmd: 'deny' }, r => say(r.ok ? '已拒绝。' : '没有等待确认的设备。')),
  revoke: () => arg ? remote({ cmd: 'revoke', id: arg }, r => say(`已撤销 ${r.revoked.length} 台设备。`)) : die('请给出设备 id 或 all。'),
  stop: () => remote({ cmd: 'stop' }, () => say('已停止。')),
};
if (!Object.hasOwn(commands, cmd)) die(HELP);
await commands[cmd]();
