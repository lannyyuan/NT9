// Protocol client used by the server tests: a paired phone without a browser.
import crypto from 'node:crypto';
import WebSocket from '../server/vendor/ws/wrapper.mjs';
import { authMessage } from '../server/devices.mjs';
export const keypair = () => { const k = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }); return { priv: k.privateKey, pub: k.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }; };
export class Phone {
  constructor(gw, { origin = gw.origins[0], host, path = '/ws', ca } = {}) {
    this.origin = origin; this.inbox = []; this.n = 0; this.waiters = [];
    this.ws = new WebSocket(gw.origins[0].replace('http', 'ws') + path, { origin, ca, headers: host ? { host } : {} });
    this.ws.on('message', d => { this.inbox.push(JSON.parse(d)); this.waiters = this.waiters.filter(f => !f()); });
    this.closed = new Promise(r => this.ws.on('close', r)); this.ws.on('error', e => { this.error = e; this.fail?.(e); });
  }
  next(match, ms = 3000) {
    return new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('no matching message; got ' + JSON.stringify(this.inbox))), ms);
      this.fail = e => { clearTimeout(t); no(e); };
      const f = () => { const i = this.inbox.findIndex(match); if (i < 0) return false; clearTimeout(t); ok(this.inbox.splice(i, 1)[0]); return true; };
      if (!f()) this.waiters.push(f);
    });
  }
  type(t) { return this.next(m => m.type === t); }
  send(o) { this.ws.send(JSON.stringify({ v: 1, ...o })); }
  async pair(gw, code, k = keypair()) { this.nonce = (await this.type('challenge')).nonce; this.send({ type: 'pair', code, key: k.pub, name: 'Test' }); await this.type('pair_wait'); gw.confirm(true); return { ...k, device: (await this.type('paired')).device }; }
  async auth(id) {
    this.nonce ??= (await this.type('challenge')).nonce;
    this.send({ type: 'auth', device: id.device, sig: crypto.sign('sha256', Buffer.from(authMessage(this.origin, this.nonce, id.device)), { key: id.priv, dsaEncoding: 'ieee-p1363' }).toString('base64') });
    const r = await this.type('ready'); this.conn = r.conn; return r;
  }
  req(action, extra = {}, id = `${this.conn}.${++this.n}`) { this.send({ type: 'req', id, action, t: Date.now(), ...extra }); return id; }
  final(id) { return this.next(m => m.type === 'ack' && m.id === id && m.final); }
  async do(action, extra, id) { return this.final(this.req(action, extra, id)); }
}
