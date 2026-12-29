// Offline checks for the README set and the local documentation it links to.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/config.mjs';
import { NATIVE } from '../server/locales.mjs';
import { catalog, LOCALES } from '../test/catalog.mjs';

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const filename = locale => locale === 'en' ? 'README.md' : `README.${locale}.md`;
const gallery = ['03-agent', '05-workspace', '06-magic', '07-input', '09-dictate', '10-settings'].map(name => `docs/screenshots/${name}.png`);
const codeFences = /^```([^\n]*)\n([\s\S]*?)^```$/gm;
const history = 'docs/engineering-guide-2026-12-28.zh-CN.md';
const counts = { local: 0, external: 0, images: 0 };
const documents = new Set(['STATUS.md', 'reports/R3-MAC.md']);
const headings = text => [...text.matchAll(/^(#{1,6}) (.+)$/gm)];
const slug = title => title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
const noFences = text => text.replace(codeFences, '');

function markdown(file) {
  const text = read(file);
  const prose = noFences(text).replace(/`[^`\n]*`/g, '');
  const definitions = new Map([...prose.matchAll(/^\[([^\]\n]+)\]:\s+(\S+)$/gm)]
    .map(([, id, target]) => [id, target]));
  const links = [...prose.matchAll(/(!?)\[([^\]\n]+)\]\(<?([^\s)<>]+)>?\)/g)]
    .map(([, image, label, target]) => ({ label, target, image: Boolean(image) }));
  for (const [, target, label] of prose.matchAll(/<img width="760" height="352" src="([^"]+)" alt="([^"]+)">/g)) {
    links.push({image:true,target,label:label.replaceAll('&quot;','"').replaceAll('&#x27;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')});
  }
  for (const [, label, id] of prose.matchAll(/\[([^\]\n]+)\]\[([^\]\n]+)\]/g)) {
    assert(definitions.has(id), `${file}: undefined reference [${id}]`);
    links.push({ label, target: definitions.get(id), image: false });
  }
  return { text, prose, definitions, links };
}

function verifyTarget(source, { target, image }) {
  if (/^[a-z][a-z\d+.-]*:/i.test(target)) {
    const url = new URL(target);
    assert(!image && url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password,
      `${source}: unexpected external target ${target}`);
    counts.external++;
    return;
  }
  const [file, fragment] = target.split('#');
  const relative = file ? path.normalize(path.join(path.dirname(source), decodeURIComponent(file))) : source;
  assert(!path.isAbsolute(file) && !relative.startsWith('../'), `${source}: target leaves the repository: ${target}`);
  assert(fs.existsSync(path.join(ROOT, relative)), `${source}: missing ${target}`);
  if (fragment) {
    const id = decodeURIComponent(fragment);
    const body = noFences(read(relative));
    const explicit = [...body.matchAll(/<a (?:id|name)="([^"]+)"[^>]*>/g)].map(match => match[1]);
    assert(explicit.includes(id) || headings(body).some(match => slug(match[2]) === id),
      `${source}: missing anchor ${target}`);
  }
  counts[image ? 'images' : 'local']++;
  if (relative.endsWith('.md')) documents.add(relative);
}

const clips = gallery.map(f=>f.replace(/\.png$/,'.gif'));
for (const file of clips) {
  const bytes = fs.readFileSync(path.join(ROOT,file));
  assert.equal(bytes.toString('ascii',0,6),'GIF89a',file);
  assert.equal(bytes.readUInt16LE(6),1098,file);
  assert.equal(bytes.readUInt16LE(8),508,file);
  assert(bytes.includes(Buffer.from('NETSCAPE2.0')),file);
  const delays = [...bytes.toString('latin1').matchAll(/\x21\xf9\x04[\s\S]([\s\S]{2})[\s\S]\x00\x2c/g)];
  assert.equal(delays.length,90,file);
  assert.equal(delays.reduce((sum,m)=>sum+Buffer.from(m[1],'latin1').readUInt16LE(0),0),720,file);
}

const seenPngs = new Set();
for (const file of gallery) {
  const bytes = fs.readFileSync(path.join(ROOT, file));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file}: PNG signature`);
  assert.equal(bytes.toString('ascii', 12, 16), 'IHDR', `${file}: missing PNG header`);
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1688, 780], `${file}: dimensions`);
  assert.equal(bytes.toString('ascii', bytes.length - 8, bytes.length - 4), 'IEND', `${file}: incomplete PNG`);
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert(!seenPngs.has(digest), `${file}: duplicate screenshot`);
  seenPngs.add(digest);
}
assert.deepEqual(fs.readdirSync(path.join(ROOT, 'docs/screenshots')).filter(file => file.endsWith('.png')).sort(),
  [...gallery.map(file => path.basename(file)), 'r64-agent.png', 'r64-restore.png'].sort(), 'unexpected or missing PNG in docs/screenshots');

const ui = new Map(catalog().map(({ key, cells }) => [key, cells]));
const current = fs.readdirSync(path.join(ROOT,'docs/screenshots/r65')).filter(f=>f.endsWith('.png')).sort();
assert.equal(current.length,8);
for(const file of current){
  const bytes=fs.readFileSync(path.join(ROOT,'docs/screenshots/r65',file));
  assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1688,780]);
  assert(!bytes.includes(Buffer.from('acTL')), 'animated PNG: '+file);
}
const canonical = markdown('README.md');
const blocks = text => [...text.matchAll(codeFences)].map(([, language, command]) => [language, command]);
const structure = prose => headings(prose).map(([, level]) => level.length);
const orderedTargets = links => links.map(({ target }) => target);
const onlyNonLanguageLinks = doc => doc.links.filter(link => !/^README(?:\.[\w-]+)?\.md$/.test(link.target));
const wordSignals = {
  en: /\bthe\b/gi, 'zh-CN': /[闲屏键码动遥]/g, 'zh-TW': /[閒螢鍵碼動遙]/g,
  ja: /\p{Script=Hiragana}/gu, ko: /\p{Script=Hangul}/gu,
  fr: /\b(?:vous|les|avec|permet)\b/gi, de: /\b(?:Sie|der|und)\b/g,
  es: /\b(?:desde|puedes|para|del)\b/gi, pt: /\b(?:você|celular|com|modo)\b/gi,
  it: /\b(?:nel|della|dalla|puoi)\b/gi, ru: /\p{Script=Cyrillic}/gu,
};
const translated = new Set();
assert.deepEqual(LOCALES, Object.keys(NATIVE), 'Host and client locale lists differ');
assert.deepEqual(fs.readdirSync(ROOT).filter(file => /^README(?:\.[\w-]+)?\.md$/.test(file)).sort(),
  LOCALES.map(filename).sort(), 'unexpected or missing README locale');

for (const [index, locale] of LOCALES.entries()) {
  const file = filename(locale);
  const doc = markdown(file);
  const expectedNav = LOCALES.map(other => other === locale ? `**${NATIVE[other]}**` : `[${NATIVE[other]}](${filename(other)})`).join(' · ');
  for(const png of current) assert(doc.text.includes('src="docs/screenshots/r65/'+png+'"'),file+' '+png);
  assert(doc.text.includes('docs/demo/NT9-Agent-Mi8.mp4'));
  assert.equal(doc.text.split('\n')[2], expectedNav, `${file}: language selector`);
  assert.match(doc.text, /^Created 2026-12-26 \(UTC\+8\) · Updated \d{4}-\d{2}-\d{2} \(UTC\+8\)$/m, `${file}: missing date history`);
  assert.equal(doc.text.split('\n')[4], canonical.text.split('\n')[4], `${file}: date parity`);
  assert(!/^@(NAV|DATES|HERO|GALLERY|SHOT|INSTALL|USB|WIFI|MANAGE|TESTS)\b/m.test(doc.text), `${file}: unexpanded placeholder`);
  assert.deepEqual(structure(doc.prose), structure(canonical.prose), `${file}: section structure`);
  assert.equal(blocks(doc.text).length, 5, `${file}: expected five command blocks`);
  assert.deepEqual(blocks(doc.text), blocks(canonical.text), `${file}: commands differ`);
  assert.deepEqual([...doc.definitions], [...canonical.definitions], `${file}: reference definitions`);
  assert.deepEqual(orderedTargets(onlyNonLanguageLinks(doc)), orderedTargets(onlyNonLanguageLinks(canonical)), `${file}: destination parity`);
  assert.deepEqual(orderedTargets(doc.links.filter(link => link.image)), clips, `${file}: screenshot sequence`);
  assert.deepEqual([...doc.text.matchAll(/^\| \*\*([^*\n]+)\*\* \|/gm)].map(match => match[1]),
    ['key.agent', 'key.ws', 'key.magic', 'input.name', 'key.dict'].map(key => ui.get(key)[index]), `${file}: five-key table labels`);
  const custom = ['settings', 'magic.tile', 'tiles.title'].map(k => ui.get(k)[index]).join(' → ');
  assert(doc.text.includes(`**${custom} · 3×3**`), `${file}: missing custom tile route`);
  for (const route of [
    ['settings', 'cat.link', 'bt'], ['settings', 'adv', 'cat.general'],
    ['settings', 'adv', 'cat.keys', 'phrases.six'], ['settings', 'mic.testButton'],
  ]) {
    const labels = route.map(key => ui.get(key)[index]).join(' → ');
    assert(doc.text.includes(`**${labels}**`), `${file}: missing exact UI path ${labels}`);
  }
  for (const key of ['start', 'mic.mac', 'phone', 'back', 'm.1', 'm.4']) {
    assert(doc.text.includes(`**${ui.get(key)[index]}**`), `${file}: missing localized UI label ${key}`);
  }
  for (const expected of ['844×390', '24+', 'ARM64', 'Intel x64', 'localhost:9909/r6/', 'M4', '120', '149', '250 ms', '300 ms', '450 ms', '600 ms', '3×3', '500 ms', '9909', 'BlackHole 2ch', 'WebCodecs Opus', 'rightalt+space', 'rightcmd']) {
    assert(doc.text.includes(expected), `${file}: missing shared fact ${expected}`);
  }
  for (const action of ['Desktop', 'Next', 'Restore']) assert(doc.prose.includes(action), file + ': missing ' + action);
  const intro = doc.prose.split('\n\n')[2];
  assert((intro.match(wordSignals[locale])?.length ?? 0) >= 2, `${file}: intro does not look localized`);
  assert(!translated.has(intro), `${file}: intro duplicates another locale`);
  translated.add(intro);
  for (const image of doc.links.filter(link => link.image)) {
    assert(doc.text.includes(`[${image.label}](${image.target.replace('.gif','.png')})`), `${file}: missing visible caption`);
    if (locale !== 'en') assert.notEqual(image.label, canonical.links.find(link => link.target === image.target).label, `${file}: untranslated caption`);
  }
  for (const link of doc.links) verifyTarget(file, link);
}

assert.match(read(history), /^Created 2026-12-26 \(UTC\+8\)\nUpdated 2026-12-27 12:18 UTC\+8\nUpdated 2026-12-28 \(UTC\+8\)/m,
  'historical engineering guide lost its dates');
const checked = new Set(LOCALES.map(filename));
for (const file of documents) {
  if (checked.has(file)) continue;
  checked.add(file);
  for (const link of markdown(file).links) verifyTarget(file, link);
}

console.log(`Verified ${LOCALES.length} equivalent README structures, ${gallery.length} animated GIFs with full-size PNGs, ${counts.images} localized image references, and ${counts.local} local links with anchors where present.`);
console.log(`Checked ${checked.size} Markdown files and ${counts.external} HTTPS reference occurrences offline (URL syntax only).`);

const htmlGallery = read('docs/NT9-Gallery.html');
for(const file of clips) assert(htmlGallery.includes(fs.readFileSync(path.join(ROOT,file)).toString('base64')),file);
assert.equal(htmlGallery.match(/data:image\/gif;base64,/g).length,6);
