import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DEFAULT_CONFIG } from '../../server/config.mjs';
import { Devices } from '../../server/devices.mjs';
import { Actions } from '../../server/actions.mjs';
import { Gateway } from '../../server/gateway.mjs';
import { FakeHelper, APPS } from '../fake-helper.mjs';
import { Phone, keypair } from '../client.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function rig(t, { limits, tls, edit } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nt9-')), config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8'));
  config.dictate = { mode: 'startstop', hotkey: 'f5', stopHotkey: 'f6' }; config.agents = structuredClone(APPS); config.agentView = 'slots'; edit?.(config);
  const helper = new FakeHelper(), devices = new Devices(dir), actions = new Actions(config, helper);
  const gw = await new Gateway({ config, devices, actions, limits, tls }).listen(0);
  helper.on('event', () => gw.refresh()); t.after(() => gw.close());
  const login = async () => { const p = new Phone(gw), id = await p.pair(gw, devices.newCode()); await p.auth(id); return { p, id }; };
  return { gw, helper, devices, login };
}
const get = (gw, p, headers = {}, method = 'GET') => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: gw.port, path: p, method, headers }, r => { let b = ''; r.on('data', d => b += d).on('end', () => ok({ code: r.statusCode, headers: r.headers, body: b })); }).on('error', no).end());

test('serves the page and offline worker only, on loopback, with a strict policy', async t => {
  const { gw } = await rig(t);
  assert.equal(gw.server.address().address, '127.0.0.1');
  const r = await get(gw, '/'); assert.equal(r.code, 200); assert.match(r.headers['content-security-policy'], /default-src 'none'.*script-src 'sha256-/); assert(!/unsafe/.test(r.headers['content-security-policy']));
  assert(!/https?:\/\/(?!www\.w3\.org|localhost:)/.test(r.body), 'no external resources');
  const probe=await get(gw,'/nt9-link',{},'HEAD');
  assert.equal(probe.code,204);assert.equal(probe.headers['x-nt9-link'],gw.usbTag);
  assert.equal(probe.headers.connection,'close');
  assert.equal((await get(gw,'/nt9-link',{host:'evil.example'},'HEAD')).code,421);
  const sw=await get(gw,'/nt9-sw.js'); assert.equal(sw.code,200); assert.match(sw.body,/nt9-ui-[a-f0-9]{16}/); assert.equal((await get(gw,'/nt9-sw.js',{host:'evil.example'})).code,421);
  for (const p of ['/docs/', '/STATUS.md', '/config/default.json', '/../package.json', '/.nt9/devices.json', '/test/', '/index.html', '/?x']) assert.equal((await get(gw, p)).code, 404, p);
  assert.equal((await get(gw, '/', { host: 'evil.example' })).code, 421); assert.equal((await get(gw, '/', {}, 'POST')).code, 405);
});
test('desktop loss at login leaves the gateway and original pairing reusable', async t => {
  const {gw,devices} = await rig(t);
  const p = new Phone(gw), id = await p.pair(gw,devices.newCode());
  const state = gw.actions.state;
  gw.actions.leo = true;
  gw.actions.state = async () => { throw Error('NeoDWM unavailable'); };
  const seen = [];
  gw.on('fault', e => seen.push(e.message));
  const receive = p.type.bind(p);
  p.type = kind => receive(kind === 'ready' ? 'bye' : kind);
  assert.equal((await p.auth(id)).reason,'desktop_unavailable');
  assert.deepEqual(seen,['NeoDWM unavailable']);
  assert.equal(gw.active,null);
  gw.actions.state = state;
  const next = new Phone(gw);
  assert.equal((await next.auth(id)).type,'ready');
  gw.actions.state = async () => { throw Error('neodwmctl state unavailable'); };
  gw.refresh();
  assert.equal((await next.type('bye')).reason,'desktop_unavailable');
  assert.equal(gw.active,null);
});

test('refuses wrong origin, wrong host and plain HTTP off loopback', async t => {
  const { gw } = await rig(t);
  for (const o of [{ origin: 'http://evil.example' }, { origin: 'null' }, { origin: `https://127.0.0.1:${gw.port}` }, { host: 'evil.example' }, { host: `localhost:${gw.port}` }, { path: '/other' }]) { const p = new Phone(gw, o); await assert.rejects(p.type('challenge'), /40[34]/, JSON.stringify(o)); }
  assert.throws(() => new Gateway({ config: {}, devices: {}, actions: {} }).listen(0, '192.168.0.2'), /HTTPS/);
});
test('refuses unpaired, forged, reused and expired pairing', async t => {
  const { gw, helper, devices } = await rig(t); const bye = async p => (await p.type('bye')).reason;
  let p = new Phone(gw); await p.type('challenge'); p.send({ type: 'req', id: 'x.1', action: 'lock', t: Date.now() }); assert.equal(await bye(p), 'protocol');
  p = new Phone(gw); await p.type('challenge'); p.send({ type: 'pair', code: 'AAAAAAAA', key: keypair().pub }); assert.equal(await bye(p), 'bad_code');
  const code = devices.newCode(); p = new Phone(gw); const id = await p.pair(gw, code); await p.auth(id);
  let q = new Phone(gw); await q.type('challenge'); q.send({ type: 'pair', code, key: keypair().pub }); assert.equal(await bye(q), 'bad_code');
  q = new Phone(gw); await q.type('challenge'); q.send({ type: 'auth', device: id.device, sig: 'AAAA' }); assert.equal(await bye(q), 'auth_failed');
  q = new Phone(gw); await q.type('challenge'); q.send({ type: 'pair', code: devices.newCode(), key: keypair().pub }); await q.type('pair_wait'); gw.confirm(false); assert.equal(await bye(q), 'denied'); assert.equal(devices.list.length, 1);
  devices.newCode(); devices.code.expires = 0; q = new Phone(gw); await q.type('challenge'); q.send({ type: 'pair', code: 'AAAAAAAA', key: keypair().pub }); assert.equal(await bye(q), 'bad_code');
  assert.deepEqual(helper.effects(), []);
});
test('one host-opened BLE request needs local approval, never a network route or a stale window', async t => {
  const {gw, devices} = await rig(t);
  const attempt = (code='', transport='ble', origin='nt9:ble:v1') => {
    const sent=[];
    const ws=Object.assign(new EventEmitter(), {
      transport, readyState:1, send(s){ sent.push(JSON.parse(s)); },
      close(){ this.readyState=3; this.emit('close'); }, terminate(){ this.close(); }
    });
    gw.open(ws,origin);
    ws.emit('message',JSON.stringify({v:1,type:'pair',code,key:keypair().pub,name:'Test'}),false);
    return {ws,sent,last:sent.at(-1)};
  };
  assert.equal(attempt().last.reason,'bad_code');
  devices.newCode();
  assert.equal(attempt().last.reason,'bad_code');
  const code=devices.newCode({allowBLE:true}), window=devices.code.window;
  assert.equal(attempt('','net').last.reason,'bad_code');
  assert.equal(attempt('','ble','https://example.invalid').last.reason,'bad_code');
  const net = new Phone(gw); await net.type('challenge');
  net.send({type:'pair',code:'',key:keypair().pub,transport:'ble',origin:'nt9:ble:v1'});
  assert.equal((await net.type('bye')).reason,'bad_code');
  const first=attempt();
  assert.equal(first.last.type,'pair_wait');assert.equal(gw.waiting.window,window);
  assert.equal(devices.list.length,0);assert.equal(gw.active,null);
  assert.equal(attempt(code).last.reason,'bad_code');
  gw.confirm(false);assert.equal(first.sent.at(-1).reason,'denied');
  assert.equal(devices.list.length,0);assert.equal(attempt().last.reason,'bad_code');
  devices.newCode({allowBLE:true});const gone=attempt();gone.ws.close();
  assert.equal(gw.confirm(true),false);assert.equal(devices.list.length,0);
  devices.newCode({allowBLE:true});const approved=attempt();
  assert.equal(approved.last.type,'pair_wait');assert.notEqual(window,gw.waiting.window);
  assert.equal(gw.confirm(true),true);assert.equal(approved.sent.at(-1).type,'paired');
  assert.equal(devices.list.length,1);assert.equal(gw.active,null);
  approved.ws.close();assert.equal(attempt().last.reason,'bad_code');
});
test('acknowledges accepted, dispatched, final with the same id', async t => {
  const { login } = await rig(t), { p } = await login(), id = p.req('ws.goto', { slot: 2 }), got = [];
  while (got.at(-1) !== 'confirmed') got.push((await p.next(m => m.type === 'ack' && m.id === id)).status);
  assert.deepEqual(got, ['accepted', 'dispatched', 'confirmed']);
  assert.equal((await p.next(m => m.type === 'state')).state.workspace.current, 2);
});
test('a repeated id runs once', async t => {
  const { login, helper } = await rig(t), { p } = await login(), id = p.req('agent.select', { slot: 1 }); await p.final(id);
  const again = await p.do('agent.select', { slot: 1 }, id); assert.equal(again.duplicate, true); assert.equal(helper.effects().length, 1);
  p.n = 100; await p.do('agent.select', { slot: 1 }); assert.equal((await p.do('agent.select', { slot: 1 }, `${p.conn}.50`)).reason, 'duplicate'); assert.equal(helper.effects().length, 2);
});
test('late requests and queued requests that waited too long are dropped', async t => {
  const { login, helper } = await rig(t, { limits: { staleMs: 200 } }), { p } = await login();
  p.send({ type: 'ping', t: Date.now() }); await p.type('pong');
  const id = `${p.conn}.${++p.n}`; p.send({ type: 'req', id, action: 'del.char', t: Date.now() - 5000 }); assert.equal((await p.final(id)).reason, 'expired');
  helper.delay = 350; const a = p.req('ws.goto', { slot: 1 }), b = p.req('ws.goto', { slot: 2 }); assert.equal((await p.final(a)).status, 'confirmed'); assert.equal((await p.final(b)).reason, 'expired'); assert.equal(helper.effects().length, 1);
});
test('a phone clock that is wrong by hours still works', async t => {
  const { login } = await rig(t), { p } = await login(); p.send({ type: 'ping', t: Date.now() - 7.2e6 }); 
  const { p: q } = await login(); const id = `${q.conn}.1`; q.send({ type: 'req', id, action: 'del.char', t: Date.now() + 7.2e6 }); assert.equal((await q.final(id)).status, 'confirmed');
});
test('rate limits: bursts are cut, retired lock never runs', async t => {
  const { login, helper } = await rig(t), { p } = await login();
  const r = await Promise.all(Array.from({ length: 30 }, () => p.do('del.char'))); assert(r.filter(x => x.reason === 'rate_limited').length >= 15);
  await sleep(300); await p.do('lock'); assert.equal((await p.do('lock')).reason, 'rate_limited'); assert.equal(helper.effects().filter(e => e.cmd === 'lock').length, 0);
});
test('malformed or oversized messages close the link without effect', async t => {
  const { login, helper } = await rig(t);
  for (const raw of ['nope', '{"v":2}', JSON.stringify({ v: 1, type: 'req', id: 'other.1', action: 'lock', t: 1 }), 'x'.repeat(5000)]) { const { p } = await login(); p.ws.send(raw); await p.closed; }
  assert.deepEqual(helper.effects(), []);
});
test('disconnect during a hold stops once; reconnect replays nothing', async t => {
  const { login, helper, gw } = await rig(t), { p, id } = await login();
  await p.do('dictate', { phase: 'press' }); p.ws.terminate(); await sleep(80); assert.deepEqual(helper.effects().map(e => e.key), ['f5', 'f6']);
  const q = new Phone(gw), r = await q.auth(id); assert.equal(r.state.dictate.on, false); assert.notEqual(q.conn, p.conn); await sleep(80); assert.equal(helper.effects().length, 2);
  q.send({ type: 'req', id: `${p.conn}.1`, action: 'lock', t: Date.now() }); assert.equal((await q.type('bye')).reason, 'protocol');
});
test('disconnect while the start is still in flight also ends it', async t => {
  const { login, helper } = await rig(t), { p } = await login(); helper.delay = 120; p.req('dictate', { phase: 'press' }); await p.next(m => m.status === 'accepted'); p.ws.terminate(); await sleep(400); assert.deepEqual(helper.effects().map(e => e.key), ['f5', 'f6']);
});
test('a silent link (no close event) ends the hold by lease', async t => {
  const { login, helper } = await rig(t, { limits: { talkMs: 150 } }), { p } = await login();
  await p.do('dictate', { phase: 'press' }); await sleep(90); p.send({ type: 'ping', t: Date.now() }); await sleep(90); assert.equal(helper.effects().length, 1); await sleep(150); assert.deepEqual(helper.effects().map(e => e.key), ['f5', 'f6']);
  await p.do('dictate', { phase: 'release_held' }); assert.equal(helper.effects().length, 2);
});
test('queued work dies with its link', async t => {
  const { login, helper } = await rig(t), { p } = await login(); helper.delay = 150; p.req('ws.goto', { slot: 1 }); p.req('ws.goto', { slot: 2 }); p.req('lock'); await sleep(50); p.ws.terminate(); await sleep(400); assert.deepEqual(helper.effects().map(e => e.n), [1]);
});
test('one active device; revoking cuts it off at once', async t => {
  const { login, gw, devices } = await rig(t), { p } = await login(), { p: q, id } = await login(); assert.equal((await p.type('bye')).reason, 'superseded');
  gw.revoke(id.device); assert.equal((await q.type('bye')).reason, 'revoked'); await q.closed; assert.equal(devices.list.length, 1);
  const r = new Phone(gw); await assert.rejects(r.auth(id)); assert.equal(r.inbox[0].reason, 'auth_failed');
});
test('fifty reconnects: no replay, no stuck hold', async t => {
  const { login, helper, gw } = await rig(t), { id } = await login();
  for (let i = 0; i < 50; i++) { const q = new Phone(gw); await q.auth(id); q.req('dictate', { phase: 'press' }); await q.next(m => m.status === 'dispatched'); q.ws.terminate(); await sleep(8); }
  await sleep(100); const k = helper.effects().map(e => e.key); assert.equal(k.length, 100); assert(k.every((x, i) => x === (i % 2 ? 'f6' : 'f5')));
});
test('HTTPS and WSS work with a certificate the client trusts', async t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nt9-')); execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-days', '2', '-subj', '/CN=nt9-test', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', d + '/k', '-out', d + '/c'], { stdio: 'ignore' });
  const cert = fs.readFileSync(d + '/c'), { gw, devices } = await rig(t, { tls: { cert, key: fs.readFileSync(d + '/k') } });
  const p = new Phone(gw, { ca: cert }), id = await p.pair(gw, devices.newCode()); await p.auth(id); assert.equal((await p.do('ws.back')).status, 'confirmed');
  await assert.rejects(new Phone(gw).type('challenge'), /self.signed|certificate/i);
  const route='/ws/return', origin='http://localhost:9911';
  await assert.rejects(new Phone(gw,{ca:cert,path:route,origin}).type('challenge'),/404/);
  gw.usbOrigin=origin;
  await assert.rejects(new Phone(gw,{ca:cert,path:route,origin:'http://localhost:9988'}).type('challenge'),/404/);
  await assert.rejects(new Phone(gw,{ca:cert,origin}).type('challenge'),/403/);
  const candidate=new Phone(gw,{ca:cert,path:route,origin});
  await candidate.type('challenge');
  candidate.send({type:'pair',code:devices.newCode(),key:keypair().pub});
  assert.equal((await candidate.type('bye')).reason,'protocol');
  assert.equal(gw.active.id,p.conn);
  const fallback=new Phone(gw,{ca:cert,path:route,origin});
  fallback.origin=origin+'>'+gw.origins[0];
  await fallback.auth(id);
  assert.equal((await fallback.do('ws.back')).status,'confirmed');
});

import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { attachBLE } from '../../server/ble.mjs';
import crypto from 'node:crypto';
import { authMessage } from '../../server/devices.mjs';

test('BLE uses the USB identity, never sends HTML, drops old sessions on disconnect', async t=>{
 const {gw,devices,helper}=await rig(t);
 const k=keypair(), d=devices.add(k.pub,'USB');
 const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),kill(){}});
 const sent=[];
 child.stdin.on('data',b=>{
   const [id,payload]=b.toString().trim().split(' ');
   if(payload==='close')return;
   const text=Buffer.from(payload,'base64').toString();
   assert(!text.includes('<html'));
   sent.push(JSON.parse(text));
 });
 const bridge=attachBLE(gw,child,()=>{});
 const rx=m=>child.stdout.write('rx one '+Buffer.from(JSON.stringify({v:1,...m})).toString('base64')+'\n');
 child.stdout.write('state advertising\nup one\n');
 assert.equal(bridge.status,'advertising');
 const nonce=sent[0].nonce;
 rx({type:'auth',device:d.id,sig:crypto.sign('sha256',Buffer.from(authMessage('nt9:ble:v1',nonce,d.id)),{key:k.priv,dsaEncoding:'ieee-p1363'}).toString('base64')});
 await sleep(60);
 const ready=sent.find(m=>m.type==='ready'); assert(ready);
 const req={type:'req',action:'pad.tap',id:ready.conn+'.1',t:Date.now()};
 rx(req);rx(req);await sleep(50);
 assert.equal(helper.effects().filter(x=>x.cmd==='tap').length,1);
 child.stdout.write('down one\n');assert.equal(gw.active,null);
 rx({...req,id:ready.conn+'.2'});await sleep(30);
 assert.equal(helper.effects().filter(x=>x.cmd==='tap').length,1);
 bridge.stop();
});

import { FakeMac } from '../fake-mac.mjs';
async function recallRig(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nt9-')), config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')), helper = new FakeHelper(), mac = new FakeMac(), devices = new Devices(dir), actions = new Actions(config, helper, undefined, {}, { mac, verifyMs: 1 });
  for (const n of ['D', 'C', 'B', 'A']) { mac.front = mac.add('codex', n); await actions.recall.watch(); }
  const gw = await new Gateway({ config, devices, actions }).listen(0); t.after(() => gw.close());
  const p = new Phone(gw), ready = await p.auth(await p.pair(gw, devices.newCode())); return { p, ready, mac, helper, actions, gw };
}
test('recall presses are not queued behind each other; only the last one switches', async t => {
  const { p, ready, mac } = await recallRig(t); assert.deepEqual(ready.state.agents, []); assert.equal(ready.state.recall.clis.length, 3); assert(!/session-|10[0-9]:/.test(JSON.stringify(ready.state.recall)));
  mac.delay = 200; const ids = []; ids.push(p.req('recall.next', { cli: 'codex' })); await sleep(60); for (let i = 0; i < 2; i++) ids.push(p.req('recall.next', { cli: 'codex' }));
  const r = await Promise.all(ids.map(i => p.final(i))); assert.deepEqual(r.map(x => x.reason ?? x.detail.project), ['B', 'superseded', 'D']); assert.deepEqual(mac.log, ['B', 'D']); await p.next(m => m.type === 'recall' && m.recall.round === 'codex');
});
test('another key drops a waiting recall and runs after the switch under way; a lost link drops it too', async t => {
  const { p, mac, helper, actions } = await recallRig(t); mac.delay = 200; const a = p.req('recall.next', { cli: 'codex' }); await sleep(60); const b = p.req('recall.next', { cli: 'codex' }), c = p.req('ws.goto', { slot: 2 });
  assert.equal((await p.final(b)).reason, 'superseded'); assert.equal((await p.final(a)).status, 'confirmed'); assert.equal((await p.final(c)).status, 'confirmed'); assert.deepEqual(mac.log, ['B']); assert.deepEqual(helper.effects().map(e => e.cmd), ['goto']); assert.equal(actions.recall.round, null);
  p.req('recall.next', { cli: 'codex' }); await sleep(60); p.req('recall.next', { cli: 'codex' }); await sleep(20); p.ws.terminate(); await sleep(450); assert.equal(mac.log.length, 2, 'the waiting one is never sent later');
});
test('recall requests carry a fixed assistant name or an opaque place only', async t => {
  for (const bad of [{ action: 'recall.next', cli: 'bash' }, { action: 'recall.next' }, { action: 'recall.new', cli: 'pi', cwd: '/' }, { action: 'recall.go', place: '../../x' }, { action: 'recall.resume', place: 'abcdefgh', session: 'x' }]) { const { p, mac } = await recallRig(t), { action, ...x } = bad; p.req(action, x); assert.equal((await p.type('bye')).reason, 'protocol'); assert.deepEqual([mac.log, mac.opened], [[], []]); }
  const { p, mac } = await recallRig(t); assert.equal((await p.do('recall.go', { place: 'abcdefgh' })).reason, 'place_gone'); assert.deepEqual(mac.opened, []);
});
