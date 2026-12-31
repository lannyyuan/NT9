// Paired devices and one-time pairing. Only public keys are stored.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PAIR_TTL = 120_000;
const MAX_TRIES = 5;

export const authMessage = (origin, nonce, device) => `nt9-auth-v1|${origin}|${nonce}|${device}`;
export const checkNumber = (key, nonce) => String(crypto.createHash('sha256').update(`${key}|${nonce}`).digest().readUInt32BE(0) % 1e6).padStart(6, '0');

export function parseKey(b64) {
  if (typeof b64 !== 'string' || b64.length > 200) return null;
  try {
    const k = crypto.createPublicKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'spki' });
    return k.asymmetricKeyType === 'ec' && k.asymmetricKeyDetails.namedCurve === 'prime256v1' ? k : null;
  } catch { return null; }
}

export class Devices {
  constructor(dir, now = Date.now) {
    this.file = path.join(dir, 'devices.json'); this.now = now; this.code = null;
    this.list = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, 'utf8')) : [];
  }
  save() {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.list, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  newCode({ allowBLE = false } = {}) {
    const value = String(crypto.randomInt(10_000)).padStart(4, '0');
    this.code = { value, window: crypto.randomUUID(), allowBLE, expires: this.now() + PAIR_TTL, tries: 0 };
    return value;
  }
  /** Consumes the code. Wrong guesses burn it after a few tries. */
  useCode(guess, { ble = false } = {}) {
    const c = this.code;
    if (!c || typeof guess !== 'string') return false;
    if (this.now() >= c.expires) { this.code = null; return false; }
    // A host-opened window permits one request, never automatic approval.
    if (guess === '' && ble && c.allowBLE) { this.code = null; return true; }
    const a = Buffer.from(guess), b = Buffer.from(c.value);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) { this.code = null; return true; }
    if (++c.tries >= MAX_TRIES) this.code = null;
    return false;
  }
  add(key, name) {
    const d = { id: crypto.randomBytes(9).toString('base64url'), name, key, paired: new Date(this.now()).toISOString() };
    this.list.push(d); this.save();
    return d;
  }
  verify(id, sig, origin, nonce) {
    const d = this.list.find(x => x.id === id), k = d && parseKey(d.key);
    if (!k || typeof sig !== 'string' || sig.length > 120) return null;
    try {
      return crypto.verify('sha256', Buffer.from(authMessage(origin, nonce, id)), { key: k, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64')) ? d : null;
    } catch { return null; }
  }
  /** Removes one device, or all when id is 'all'. Returns the removed ids. */
  revoke(id) {
    const gone = this.list.filter(d => id === 'all' || d.id === id).map(d => d.id);
    this.list = this.list.filter(d => !gone.includes(d.id));
    if (gone.length) this.save();
    return gone;
  }
}
