import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium,webkit} from 'playwright-core';
import {startPortable} from '../../server/portable.mjs';

for (const engine of [chromium,webkit]) test(engine.name()+' portable keyboard and pad',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9-browser-'));
 const h=await startPortable({dir,port:0});
 t.after(async()=>{await h.close();fs.rmSync(dir,{recursive:true,force:true});});
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:'+h.gw.port+'/#p='+h.devices.newCode());
 assert.equal(await page.textContent('#check'),h.gw.waiting.check);
 h.gw.confirm(true);
 await page.click('#done');
 await page.waitForSelector('#app.live');
 assert.equal(await page.textContent('[data-vk="⌃"]'),'Ctrl');
 assert.equal(await page.locator('[data-vk="⌘"]').count(),0);
 assert.ok(await page.isDisabled('[data-key="4"]'));
 const requests=[];
 const run=h.gw.actions.run.bind(h.gw.actions);
 h.gw.actions.run=async m=>{requests.push(m);return run(m)};
 await page.tap('[data-vk="⌃"]');
 await page.tap('[data-vk="c"]');
 await page.tap('#mode');
 await page.waitForSelector('#pad');
 assert.ok(requests.some(m=>m.action==='input.key'&&m.mods===4&&m.code===8));
 // Feed Leo capabilities through the real gateway without changing the Mac desktop.
 const original=await h.gw.actions.state();
 h.gw.actions.state=async()=>({...original,portable:{...original.portable,leo:true},
   workspace:{count:9,current:1,direct:Array(9).fill(true),step:true},
   agents:[{slot:2,name:'Codex',icon:'agent',enabled:true,do:'launch',target:''}]});
 await page.reload();
 await page.waitForSelector('[data-act="agent.select"][data-slot="2"]');
 await page.tap('[data-act="agent.select"][data-slot="2"]');
 await page.tap('[data-key="1"]');
 await page.tap('[data-act="ws.goto"][data-slot="9"]');
 await page.waitForTimeout(150);
 assert.ok(requests.some(m=>m.action==='agent.select'&&m.slot===2));
 assert.ok(requests.some(m=>m.action==='ws.goto'&&m.slot===9));
 assert.deepEqual(errors,[]);
});
