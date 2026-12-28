import { chromium, webkit } from 'playwright-core';
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// Load the real client definitions without starting any connection.
const source = fs.readFileSync(new URL('../../client/index.html', import.meta.url), 'utf8');
const start = source.indexOf('/* ---------- start ---------- */');
assert(start > 0);
for (const type of [chromium, webkit]) {
  test(type.name() + ' resin keycaps: icons, faces, labels and fixed hit areas', async t => {
    const browser = await type.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.setContent(source.slice(0, start) + '</script></body>');
    await page.evaluate(()=>{live=true;sheet.hidden=true;mode=base='ws';render()});
    assert.equal(await page.locator('.halo .beam:visible').count(),0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    for(const [i,m] of ['agent','ws','magic','mouse','dict'].entries()){
      await page.evaluate(m=>{mode=m;render()},m);
      const glow=page.locator('.halo:visible');
      assert.equal(await glow.count(),1);
      assert.equal(await glow.evaluate(el=>el.parentElement.dataset.key),String(i));
      assert.equal(await glow.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
      assert.equal(await glow.evaluate(el=>getComputedStyle(el.querySelector('.beam')).animationDuration),'7.2s');
    }
    const offset=()=>page.evaluate(()=>getComputedStyle(document.querySelector('.on .halo .beam')).strokeDashoffset);
    const x=await offset();await page.waitForFunction(v=>getComputedStyle(document.querySelector('.on .halo .beam')).strokeDashoffset!==v,x,{timeout:4000});
    await page.emulateMedia({reducedMotion:'reduce'});
    for (const [width, height] of [[320,568],[568,320],[640,320],[667,375],[844,390],[390,844]]) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(() => {
        live = true; mode = base = 'ws'; sheet.hidden = true;
        const issues = [];
        let count = 0;
        for (const l of LANGS) {
          lang = l; render();
          for (const el of document.querySelectorAll('#keys .key')) {
            const s = el.querySelector('span'), svg = el.querySelector('svg');
            const before = el.getBoundingClientRect();
            el.classList.add('down');
            const after = el.getBoundingClientRect();
            const movement = getComputedStyle(s).transform;
            el.classList.remove('down');
            if (s.scrollWidth > s.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1 ||
                el.scrollHeight > el.clientHeight + 1 || svg.getBoundingClientRect().width < 8 ||
                s.offsetHeight > el.offsetHeight - 5 || !getComputedStyle(el, '::before').backgroundImage.includes('gradient') ||
                before.x !== after.x || before.y !== after.y || movement === 'none')
              issues.push([l, s.innerText]);
            count++;
          }
        }
        return { count, issues };
      });
      assert.deepEqual(result, {count:55, issues:[]}, width + 'x' + height);
    }
  });
}
