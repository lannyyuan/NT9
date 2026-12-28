// Reads the text table straight out of the phone page, so the tests see exactly what ships.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/config.mjs';

export const LOCALES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'fr', 'de', 'es', 'pt', 'it', 'ru'];
export const page = fs.readFileSync(path.join(ROOT, 'client', 'index.html'), 'utf8');
export function catalog() {
  const block = page.split('/* i18n:start */')[1]?.split('/* i18n:end */')[0];
  if (!block) throw new Error('the page has no text table');
  return block.split('\n').filter(l => /^[a-z][\w.]*\|/.test(l)).map(l => { const [key, ...cells] = l.split('|'); return { key, cells }; });
}
