import {discovery} from './discovery.mjs';
// One HTTP(S) page, one WebSocket, one active device.
import {microphone} from './mic.mjs';
import {doubaoActive} from './doubao-route.mjs';
import {cancelHostCapture,hostCapture} from './host-capture.mjs';
import {forwardMic, micReply} from './mic-session.mjs';
import {settings,settingsRequest} from './settings.mjs';
import {readNames,saveNames} from './workspaces.mjs';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';
import { MAC_RUNTIME, ROOT } from './config.mjs';
import { parseKey, checkNumber } from './devices.mjs';
import { wellFormed } from './actions.mjs';

export const LIMITS = { authMs: 10_000, confirmMs: 60_000, staleMs: 1500, idleMs: 25_000, talkMs: 2000, maxOpen: 8, burst: 12, perSecond: 12, moveBurst: 60, movePerSecond: 140, lockEveryMs: 3000 };

class Bucket {
  constructor(size, rate, now) { Object.assign(this, { size, rate, now, left: size, at: now() }); }
  take() { const t = this.now(); this.left = Math.min(this.size, this.left + (t - this.at) / 1000 * this.rate); this.at = t; return this.left >= 1 ? (this.left--, true) : false; }
}
const pageHeaders = (html, hosts, tls, fallback='') => {
  const hash = tag => [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
  return {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
    // Style attributes are not used; the timer width is set from script, which CSP allows.
    'content-security-policy': `default-src 'none'; script-src ${hash('script')}; style-src ${hash('style')}; img-src data:; worker-src 'self'; connect-src 'self' ${fallback} ${hosts.map(h => `${tls ? 'wss' : 'ws'}://${h}`).join(' ')}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  };
};

export class Gateway extends EventEmitter {
  /** @param o {config, devices, actions, metrics?, tls?, now?, limits?} */
  constructor(o) {
    super();
    Object.assign(this, { now: Date.now, ...o, limits: { ...LIMITS, ...o.limits } });
    this.actions.recall?.on('change', recall => { if (this.active?.id) this.send(this.active, { type: 'recall', recall }); }).on('fault', e => this.emit('fault', e));
    this.sendMic=(c,m)=>{micReply(c,m);this.send(c,m)};
    this.audio=microphone(o.micBin,this.actions,this.sendMic,{metrics:this.metrics});
    if(this.audio?.doubao)this.capture={
      actions:this.actions, active:()=>doubaoActive(o.micBin),
      record:sample=>this.metrics?.write?.(sample),
      send:(c,m)=>{if(this.active===c&&!c.gone)this.send(c,m)}
    };
    this.usbTag=crypto.randomBytes(12).toString('base64url');
    this.active = null; this.waiting = null; this.html = fs.readFileSync(path.join(ROOT, 'client', 'index.html'), 'utf8');
  }
  listen(port, address = '127.0.0.1') {
    const loop = address === '127.0.0.1';
    this.server = this.tls ? https.createServer({ ...this.tls, minVersion: 'TLSv1.2' }) : http.createServer();
    if (!loop && !this.tls) throw new Error('非回环地址必须使用 HTTPS');
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false, clientTracking: true });
    this.server.on('request', (q, r) => this.page(q, r));
    this.server.on('upgrade', (q, s, h) => this.upgrade(q, s, h));
    this.server.headersTimeout = 5000; this.server.requestTimeout = 5000;
    return new Promise((ok, fail) => this.server.once('error', fail).listen(port, address, () => {
      this.port = this.server.address().port;
      const names = loop ? ['127.0.0.1', 'localhost'] : [address];
      this.hosts = names.map(n => `${n}:${this.port}`);
      // Optional phone-side port forwarded over USB/SSH. Keep the Host/Origin pair exact.
      const forwarded=process.env.NT9_USB_FORWARD_PORT;
      if(loop && /^\d{1,5}$/.test(forwarded) && +forwarded>0 && +forwarded<=65535 && +forwarded!==this.port){
        this.hosts.push('localhost:'+Number(forwarded));
      }
      this.origins = this.hosts.map(h => `${this.tls ? 'https' : 'http'}://${h}`);
      this.headers = pageHeaders(this.html, this.hosts, this.tls);
      if(!loop&&this.tls&&process.env.NT9_DISCOVERY==='1')this.directory=discovery(address,this.port,this.config.hostName);
      ok(this);
    }));
  }
  async enableUSB() {
    if (!this.tls) return;
    const hosts=['localhost','127.0.0.1'].map(n=>n+':'+this.port);
    const forward=Number(process.env.NT9_USB_FORWARD_PORT);
    if(Number.isInteger(forward)&&forward>0&&forward<=65535&&forward!==this.port)hosts.push('localhost:'+forward);
    const origins=hosts.map(h=>'http://'+h);
    // Different browser origins, one pairing registry and one active controller.
    const html=this.html.replace('<head>', '<head><meta name="nt9-lan" content="'+this.origins[0]+'">');
    this.usbOrigin='http://localhost:'+(forward||this.port);
    const gateway=this;
    const local={get usbEnrollment(){return gateway.usbEnrollment},hosts,origins,html,lanOrigin:this.origins[0],config:this.config,actions:this.actions,lanWS:'wss://'+this.hosts[0],get usbTag(){return gateway.usbTag},usbPort:forward||this.port,headers:pageHeaders(html,hosts,false)};
    this.usbEndpoint=local;
    const usb=http.createServer((q,r)=>this.page.call(local,q,r));
    usb.on('upgrade',(q,s,h)=>this.upgrade(q,s,h,local));
    await new Promise((ok,no)=>usb.once('error',no).listen(this.port,'127.0.0.1',ok));
    this.usb=usb;
  }
  page(q, r) {
    q.resume();
    if (!this.hosts.includes(q.headers.host)) { r.writeHead(421).end(); return; }
    if (!this.tls && q.url==='/nt9-link' && q.method==='HEAD') {
      // An established ADB stream may outlive its reverse mapping.
      const cors=this.lanOrigin&&q.headers.origin===this.lanOrigin?{'access-control-allow-origin':this.lanOrigin,'access-control-expose-headers':'x-nt9-link','vary':'Origin'}:{};
      r.writeHead(204,{...cors,'connection':'close','cache-control':'no-store','x-nt9-link':this.usbTag,...(this.usbEnrollment?{'x-nt9-enroll':this.usbEnrollment}:{})}).end(); return;
    }
    if (q.url === '/nt9-sw.js' && q.method==='GET') {
      const digest=crypto.createHash('sha256').update(this.html);
      for(const file of ['r6.js','r6.css','nt9-sw.js'])digest.update(fs.readFileSync(path.join(ROOT,'client',file)));
      const version=digest.digest('hex').slice(0,16);
      const worker=fs.readFileSync(path.join(ROOT,'client','nt9-sw.js'),'utf8').replace('__VERSION__',version);
      r.writeHead(200,{'content-type':'text/javascript','cache-control':'no-cache','x-content-type-options':'nosniff'}).end(worker);
      return;
    }
    if (q.url === '/r6' || q.url === '/r6/') {
      if (!['GET','HEAD'].includes(q.method)) return r.writeHead(405).end();
      const asset=name=>fs.readFileSync(path.join(ROOT,'client',name),'utf8');
      const usb=this.usbPort||(this.usb?Number(process.env.NT9_USB_FORWARD_PORT)||this.port:0);
      const label=this.actions?.leo?'NT9 Leo':MAC_RUNTIME?'NT9-I':process.platform==='darwin'?'NT9':'';
      const info='<meta name="nt9-host" content="'+encodeURIComponent(this.config.hostName)+'"><meta name="nt9-ble" content="'+label+'">';
      const html=this.html.replace('<head>',()=>'<head>'+info+(usb?'<meta name="nt9-usb" content="'+usb+'">':'')).replace('</style>',()=>asset('r6.css')+'\n</style>')
        .replace('/* ---------- start ---------- */',()=>asset('r6.js')+'\n');
      return r.writeHead(200,pageHeaders(html,this.hosts,this.tls,this.lanWS||(this.tls&&usb?'http://localhost:'+usb:''))).end(q.method==='GET'?html:undefined);
    }
    if (q.url !== '/') { r.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405).end(); return; }
    r.writeHead(200, this.headers).end(q.method === 'GET' ? this.html : undefined);
  }
  upgrade(q, socket, head, endpoint=this) {
    const i = endpoint.origins.indexOf(q.headers.origin);
    const refuse = code => { socket.on('error', () => {}); socket.end(`HTTP/1.1 ${code}\r\nconnection: close\r\n\r\n`); };
    // Only the configured USB bootstrap page can use this TLS listener.
    // Bind its signature to both origins. Pairing still uses the normal route.
    if(q.url==='/ws/return' && endpoint===this && this.tls && this.usbOrigin &&
       q.headers.host===this.hosts[0] && q.headers.origin===this.usbOrigin){
      if(this.wss.clients.size>=this.limits.maxOpen)return refuse('503 Service Unavailable');
      return this.wss.handleUpgrade(q,socket,head,ws=>this.open(ws,this.usbOrigin+'>'+this.origins[0],true));
    }
    if (q.url !== '/ws') return refuse('404 Not Found');
    if (i < 0 || endpoint.hosts[i] !== q.headers.host) return refuse('403 Forbidden');
    if (this.wss.clients.size >= this.limits.maxOpen) return refuse('503 Service Unavailable');
    this.wss.handleUpgrade(q, socket, head, ws => this.open(ws, q.headers.origin,false,!!this.usbEnrollment && !!this.usbPresent && q.headers.origin===this.usbOrigin && q.socket.localAddress==="127.0.0.1" && q.socket.remoteAddress==="127.0.0.1" && endpoint===(this.tls?this.usbEndpoint:this)));
  }

  open(ws, origin, returning=false,usbLocal=false) {
    const c = { ws, origin, returning, usbLocal, nonce: crypto.randomBytes(24).toString('base64url'), device: null, id: null, last: 0, seen: new Map(), chain: Promise.resolve(), solid: Promise.resolve(), depth: 0 };
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      let m; try { m = binary ? null : JSON.parse(data); } catch { m = null; }
      if (!m || typeof m !== 'object' || m.v !== 1) return this.bye(c, 'protocol');
      this.message(c, m);
    });
    ws.on('close', () => this.closed(c));
    this.deadline(c, this.limits.authMs, 'auth_failed');
    this.send(c, { type: 'challenge', micSession:1, nonce: c.nonce, ...(origin==='nt9:ble:v1'||origin.startsWith('http://localhost:')||origin.startsWith('http://127.0.0.1:')?{usbTag:this.usbTag}:{}), ...(ws.blePayload?{blePayload:ws.blePayload}:{}) });
  }
  send(c, m) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify({ v: 1, ...m })); }
  bye(c, reason) {
    if(c.ws.transport==='ble')this.emit('ble_disconnect',reason);
    clearTimeout(c.timer); this.send(c, { type: 'bye', reason }); this.closed(c); c.ws.close(4000, reason); setTimeout(() => c.ws.terminate(), 500).unref(); }
  deadline(c, ms, reason) { clearTimeout(c.timer); c.timer = setTimeout(() => this.bye(c, reason), ms); }
  /** Runs once per connection. Ends any held talk and drops whatever was still queued. */
  closed(c) {
    if (c.gone) return;
    c.gone = true; cancelHostCapture(c); this.audio?.stop(c); clearTimeout(c.timer); clearTimeout(c.talkTimer);
    if (this.waiting?.c === c) { this.waiting = null; this.emit('pair_gone'); }
    if (this.active === c) { this.active = null; this.actions.recall?.interrupt(); this.actions.linkLost(); this.emit('offline', c.device); }
  }

  message(c, m) {
    if (c.gone) return;
    if(c.usbChecking)return this.bye(c,"protocol");
    if (c.device) {
      if (m.type === 'mic' && this.active===c && m.conn===c.id){
        if(['host','probe','start'].includes(m.op))cancelHostCapture(c);
        return forwardMic(c,m,this.audio,this.sendMic);
      }
      if(m.type==='hosts'&&this.active===c&&m.conn===c.id){
        if(c.listing)return;
        c.listing=true;
        Promise.resolve(this.directory?.scan()||[]).then(hosts=>{
          c.listing=false;
          if(this.active===c)this.send(c,{type:'hosts',hosts});
        });
        return;
      }
      if (m.type === 'req') return this.request(c, m);
      if (m.type === 'ble_setup' && this.active === c && c.origin !== 'nt9:ble:v1') { this.emit('ble_setup'); return; }
      if (m.type === 'ping') return this.ping(c, m);
      if (m.type === 'unpair') { this.revoke(c.device.id); return; }
      return this.bye(c, 'protocol');
    }
    if (m.type === 'pair' && !c.tried && !c.returning) return this.pair(c, m);
    if (m.type === 'auth' && !c.waiting) return this.auth(c, m);
    this.bye(c, 'protocol');
  }
  async pair(c, m) {
    c.tried = true;
    // Only the encrypted native BLE bridge sets both markers. Never trust a
    // route, device name, or transport flag provided by the phone.
    const ble = c.ws.transport === 'ble' && c.origin === 'nt9:ble:v1' && !c.returning;
    const manualWindow=this.devices.code?.window;
    const usb=!!(c.usbLocal && this.usbPresent && !c.returning && m.usbEnroll===1 && m.code==='');
    if (!parseKey(m.key)||this.waiting) return this.bye(c,'bad_code');
    if(usb){
      if(this.active||this.now()<(this.nextUsbRequest||0))return this.bye(c,'busy');
      this.nextUsbRequest=this.now()+2500;
      c.usbChecking=true;
      const ok=await this.usbPresent().catch(()=>false);
      c.usbChecking=false;
      if(c.gone)return;
      if(!ok||this.waiting||this.active)return this.bye(c,'usb_unavailable');
    }else if(!this.devices.useCode(m.code,{ble}))return this.bye(c,'bad_code');
    const window=usb?crypto.randomUUID():manualWindow;
    const name = String(m.name ?? '').replace(/[^\p{L}\p{N} .·_-]/gu, '').slice(0, 40) || 'Device';
    c.waiting = true;
    this.waiting = { c, usb, window, key: m.key, name, check: checkNumber(m.key, c.nonce) };
    this.deadline(c, this.limits.confirmMs, 'pair_timeout');
    this.send(c, { type: 'pair_wait' });
    this.emit('pair_wait', { name, check: this.waiting.check });
  }
  // The Mac dialog rechecks its mapping and passes the exact pending request.
  // The Leo dialog delegates its second check here. Keep non-USB and CLI
  // confirmation synchronous, including rejections.
  async confirmLeoUSB(w) {
    if(w.checking)return false;
    w.checking=true;
    let present=false;
    try{present=await this.usbPresent()}catch{}
    if(this.waiting!==w||w.c.gone)return false;
    return this.confirm(!!present&&!this.active,w);
  }
  confirm(yes, checked) {
    const w = this.waiting;
    if (!w) return false;
    if (yes && w.usb) {
      if (this.usbEnrollment==='leo-v1' && !checked) return this.confirmLeoUSB(w);
      if (checked!==w || this.active) return false;
    }
    this.waiting = null; w.c.waiting = false;
    if (!yes) { this.bye(w.c, 'denied'); return true; }
    const d = this.devices.add(w.key, w.name);
    this.deadline(w.c, this.limits.authMs, 'auth_failed');
    this.send(w.c, { type: 'paired', device: d.id });
    this.emit('paired', d);
    return true;
  }
  async auth(c, m) {
    const d = typeof m.device === 'string' && this.devices.verify(m.device, m.sig, c.origin, c.nonce);
    if (!d) return this.bye(c, 'auth_failed');
    c.nonce = null; c.device = d; c.id = crypto.randomBytes(9).toString('base64url');
    if (this.active) this.bye(this.active, 'superseded');
    this.active = c;
    c.rate = new Bucket(this.limits.burst, this.limits.perSecond, this.now); c.moves = new Bucket(this.limits.moveBurst, this.limits.movePerSecond, this.now);
    c.skew = [Infinity, Infinity]; c.skewAt = this.now();
    this.deadline(c, this.limits.idleMs, 'idle');
    let state;
    try {
      state = {...await this.actions.state(), layout:readNames(this.workspaceFile)};
    } catch (error) {
      // A desktop can exit while the phone is connecting. Keep the listener and pairing.
      this.emit('fault', error);
      if (!c.gone) this.bye(c, this.stateFailure(error));
      return;
    }
    if (c.gone) return;
    const hostOS=({darwin:'macos',linux:'linux',win32:'windows'})[process.platform]??null;
    this.send(c, { type: 'ready', ...(c.usbLocal&&this.usbPeer?{usbPeer:this.usbPeer}:{}), conn: c.id, host: this.config.hostName, hostOS, timing: this.config.timing, state });
    this.emit('online', d);
  }
  ping(c, m) {
    this.deadline(c, this.limits.idleMs, 'idle');
    this.late(c, m.t);
    if (c.talkTimer) this.talkLease(c);
    if (Array.isArray(m.lat)) for (const x of m.lat.slice(0, 40)) if (Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1])) this.metrics?.latency(x[0], x[1]);
    this.send(c, { type: 'pong' });
    this.actions.recheck?.().then(changed => { if (changed) this.refresh(); }); // the phone pings every few seconds: catch host changes macOS does not announce
  }
  /**
   * Delay of this message beyond the fastest recent one. Needs no clock agreement between phone and Mac.
   * The baseline covers the last 5 to 10 minutes so clock drift cannot build up.
   */
  late(c, t) {
    if (!Number.isFinite(t)) return Infinity;
    const now = this.now(), d = now - t;
    if (now - c.skewAt > 300_000) { c.skew = [c.skew[1], Infinity]; c.skewAt = now; }
    c.skew[1] = Math.min(c.skew[1], d);
    return d - Math.min(...c.skew);
  }
  /** While a finger is down on Dictate the phone reports twice a second; silence ends the talk. */
  talkLease(c) { clearTimeout(c.talkTimer); c.talkTimer = setTimeout(() => { c.talkTimer = null; cancelHostCapture(c); this.actions.linkLost(); }, this.limits.talkMs); }

  request(c, m) {
    const [conn, num] = String(m.id).split('.'), n = Number(num);
    const setting=this.active===c && settingsRequest(m);
    const editing=m.action==='ws.names' && this.active===c && typeof m.revision==='string'
      && Object.keys(m).sort().join()==='action,id,names,revision,t,type,v';
    if (conn !== c.id || !/^[1-9]\d{0,9}$/.test(num) || (!setting && !editing && !wellFormed(m))) return this.bye(c, 'protocol');
    if (n <= c.last) { const old = c.seen.get(m.id); this.send(c, old ? { ...old, duplicate: true } : { type: 'ack', id: m.id, status: 'rejected', reason: 'duplicate', final: true }); return; }
    c.last = n;
    const move = ['pad.move','pad.scroll','pad.nav'].includes(m.action), ending = m.action === 'pad.dragEnd' || (m.action === 'dictate' && ['release','release_held','cancel'].includes(m.phase)), t0 = this.now();
    const ack = (status, extra = {}) => {
      const a = { type: 'ack', id: m.id, status, ...extra };
      if (!move) { c.seen.set(m.id, a); if (c.seen.size > 64) c.seen.delete(c.seen.keys().next().value); }
      if (!move || status === 'rejected') this.send(c, a);
      if (extra.final && !move) this.metrics?.action(m.action, m.slot, status, extra.reason, this.now() - t0);
    };
    const refuse = reason => ack('rejected', { reason, final: true });
    if(c.mic&&!c.mic.test&&!ending)return refuse('unavailable');
    const late = this.late(c, m.t);
    if (!ending) {
      if (late > this.limits.staleMs) return refuse('expired');
      if (!(move ? c.moves : c.rate).take()) return refuse('rate_limited');
      if (m.action === 'lock') { if (t0 - (this.lastLock ?? -Infinity) < this.limits.lockEveryMs) return refuse('rate_limited'); this.lastLock = t0; }
    }
    if(!move)cancelHostCapture(c);
    const capture=this.capture&&m.action==='dictate'?hostCapture(c,m,this.capture):null;
    if (m.action === 'dictate' && m.phase !== 'toggle') { if (m.phase === 'press') this.talkLease(c); else { clearTimeout(c.talkTimer); c.talkTimer = null; } }
    if (!move) ack('accepted');
    // One at a time, in order. Whatever waited too long, or outlived its link, is dropped.
    const recall = m.action.startsWith('recall.'), keys = c.keys = (c.keys ?? 0) + (recall ? 0 : 1);
    const act = async () => {
      if (recall && c.keys !== keys) return refuse('superseded'); // another key arrived right behind it
      if (!ending && c.gone) return;
      if (!ending && this.actions.prefs?.editing && !m.action.startsWith('prefs.')) return refuse('busy');
      if (!ending && late + this.now() - t0 > this.limits.staleMs) return refuse('expired');
      try {
        if(capture&&(m.phase==='press'||m.phase==='toggle')&&!await capture.prepare())return refuse('superseded');
        const r = setting ? (this.active===c && (m.action==='settings.read'||(!/DRY RUN/.test(this.config.hostName)&&!this.actions.helper?.dryRun&&this.settingsWrite))
          ? settings(this.actions,m) : {status:'rejected',reason:'unavailable'}) : editing ? (this.active===c && !/DRY RUN/.test(this.config.hostName)
          ? saveNames(m,this.workspaceFile) : {status:'rejected',reason:'unavailable'}) : await this.actions.run(m, () => ack('dispatched'),()=>!c.gone&&this.active===c);
        // Observation/retry must never hold up key-up on the action queue.
        void capture?.dispatched(r);
        ack(r.status, { final: true, ...(r.reason ? { reason: r.reason } : {}), ...(r.detail ? { detail: r.detail } : {}) });
        if (editing || ['agent.select','desktop.open','prefs.bind','prefs.edit'].includes(m.action) && r.status !== 'rejected') this.refresh();
        if (c.gone && ['dictate','pad.dragStart'].includes(m.action)) await this.actions.linkLost();
      } catch (e) { this.emit('fault', e); refuse('internal'); }
    };
    // Recall presses go straight in: it runs one switch at a time itself and keeps only the last intent.
    // They still wait for earlier keys, and later keys end the walk and wait for the switch under way.
    if(m.action==='prefs.edit'||m.action==='prefs.tile'){void act();return}
    if (recall) c.chain = Promise.all([c.chain, c.solid.then(act)]);
    else { this.actions.recall?.interrupt(); c.solid = c.chain = c.chain.then(act); }
  }

  stateFailure(error) {
    return this.actions.leo && /neodwmctl|NeoDWM unavailable|neodwm\/ctl\.sock/i.test(String(error?.message))
      ? 'desktop_unavailable' : 'host_unavailable';
  }

  /** Coalesced push of the real host state. */
  refresh() {
    if (this.refreshing) { this.again = true; return; }
    this.refreshing = true;
    setTimeout(async () => {
      const c = this.active;
      try {
        const state = {...await this.actions.state(), layout:readNames(this.workspaceFile)};
        if (c?.id && this.active === c) this.send(c, { type: 'state', state });
      } catch (e) {
        this.emit('fault', e);
        if (c?.id && this.active === c && this.stateFailure(e)==='desktop_unavailable') this.bye(c,'desktop_unavailable');
      }
      this.refreshing = false; if (this.again) { this.again = false; this.refresh(); }
    }, 60);
  }
  revoke(id) {
    const gone = this.devices.revoke(id);
    if (this.active && gone.includes(this.active.device.id)) this.bye(this.active, 'revoked');
    return gone;
  }
  async close() {
    this.actions.recall?.stop();
    this.directory?.close();
    this.usb?.close(); this.usb?.closeAllConnections();
    for (const ws of this.wss.clients) if (ws !== this.active?.ws) ws.terminate();
    if (this.active) this.bye(this.active, 'shutdown');
    await this.actions.linkLost();
    await new Promise(r => { this.server.close(r); setTimeout(() => { for (const ws of this.wss.clients) ws.terminate(); this.server.closeAllConnections(); }, 100); });
  }
}
