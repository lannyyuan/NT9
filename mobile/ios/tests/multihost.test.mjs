import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webkit} from 'playwright-core';
const read=n=>fs.readFileSync(new URL('../../build/ios/assets/'+n,import.meta.url),'utf8');
test('all three iOS profiles retain separate saved BLE peers and IndexedDB keys',async t=>{
 const b=await webkit.launch();t.after(()=>b.close());
 const p=await b.newPage({viewport:{width:750,height:368}});
 p.setDefaultTimeout(5000);
 const slots=[2,3,4],names=['mac-M4','Leo','Mac-Intel'];
 const urls=slots.map(i=>read(i+'.url'));
 assert.equal(new Set(urls.map(x=>new URL(x).origin)).size,3);
 assert.ok(urls.every(x=>x.startsWith('https://')&&x.endsWith('/r6/')));
 await p.route('**/*',r=>urls.includes(r.request().url())?r.fulfill({body:read(slots[urls.indexOf(r.request().url())]+'.html'),contentType:'text/html'}):r.abort());
 await p.addInitScript(()=>{window.ops=[];window.webkit={messageHandlers:{nt9:{postMessage:m=>ops.push(JSON.parse(m))}}}});
 const seen=new Set();
 for(const i of [0,1,2,0,2,1]){
  await p.goto(urls[i]);await p.waitForSelector('#go');assert.equal(await p.locator('#code').isVisible(),false);await p.click('#manualPair');assert.ok(await p.locator('#code').isVisible());await p.click('#manualPair');
  const old=await p.evaluate(async i=>{
   const old=[store.get('blePeer',''),await idb('readonly',k=>k.get('test-marker'))];
   store.set('blePeer','peer-'+i);await idb('readwrite',k=>k.put('slot-'+i,'test-marker'));
   return old;
  },i);
  if(seen.has(i))assert.deepEqual(old,['peer-'+i,'slot-'+i]);
  else {assert.equal(old[0],'');assert.ok(old[1]==null);seen.add(i);}
  await p.click('#pickHost6');
  assert.equal(await p.locator('[data-host6]').count(),3);
  const next=(i+1)%3;
  await p.locator('[data-host6]').filter({hasText:names[next]}).click();
  assert.equal(await p.evaluate(()=>ops.find(x=>x[0]==='host')?.[1]),String(slots[next]));
 }
});
