import test from 'node:test';
import assert from 'node:assert/strict';
import {webkit,chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
for(const [platform,engine] of [['ios',webkit],['android',chromium]]){
test(platform+' Dictate hold and tap both follow selected phone mic', async t=>{
 const browser=await engine.launch();t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:740,height:360},hasTouch:true});
 page.setDefaultTimeout(4500);
 const url=read('../build/'+platform+'/assets/4.url');
 await page.route('**/*',r=>r.request().url()===url?r.fulfill({body:read('../build/'+platform+'/assets/4.html'),contentType:'text/html'}):r.abort());
 await page.addInitScript(platform=>{if(platform==='android')window.NT9={post(){}};else window.webkit={messageHandlers:{nt9:{postMessage(){}}}}},platform);
 await page.goto(url);await page.waitForSelector('#go');
  assert.equal(await page.locator('#code').isVisible(),platform!=='ios');
 await page.evaluate(()=>{
   window.events=[];live=true;medium='ble';store.set('phoneMic','1');
   S={dictate:{mode:'dual'},voicePad:true,agents:[],magic:[],workspace:{}};
   closeSheet();
   micStart=()=>{events.push('start');mic={}};
   micStop=()=>{if(mic)events.push('stop');mic=null};
   send=()=>{events.push('host');return true};
 });
 const key=page.locator('[data-key="4"]');
 const box=await key.boundingBox();
 await page.mouse.move(box.x+20,box.y+20);
 await page.mouse.down();
 await page.waitForTimeout(900);
 assert.deepEqual(await page.evaluate(()=>events),['start']);
 await page.mouse.up();
 assert.deepEqual(await page.evaluate(()=>events),['start','stop']);
 await key.tap();
 assert.deepEqual(await page.evaluate(()=>events),['start','stop','start']);
 await key.tap();
 assert.deepEqual(await page.evaluate(()=>events),['start','stop','start','stop']);
});

test(platform+' Mac Mic reconciles stale state and persists only after a successful reply',async t=>{
 const browser=await engine.launch();t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:740,height:360}});
 const url=read('../build/'+platform+'/assets/4.url');
 await page.route('**/*',r=>r.request().url()===url?r.fulfill({body:read('../build/'+platform+'/assets/4.html'),contentType:'text/html'}):r.abort());
 await page.goto(url);await page.waitForSelector('#go');
  assert.equal(await page.locator('#code').isVisible(),platform!=='ios');
 const state=await page.evaluate(()=>{
  const sent=[];
  live=true;medium='ble';conn='fixture';ident={};hostName='Mac-Intel';
  S={dictate:{mode:'dual'},voicePad:true,agents:[],magic:[],workspace:{}};
  ws={readyState:1,send:s=>{const x=JSON.parse(s);if(x.type==='mic')sent.push(x.op)}};
  store.set('phoneMic','1');advanced('sound');
  document.querySelector('#hostMic').click();
  const pending=store.get('phoneMic');
  micReply({event:'host',ok:false});const failed=store.get('phoneMic');
  document.querySelector('#hostMic').click();micReply({event:'host',ok:true});
  document.querySelector('#hostMic').click();
  return {sent,pending,failed,final:store.get('phoneMic')};
 });
 assert.deepEqual(state,{sent:['host','host','host'],pending:'1',failed:'1',final:'0'});
});
}
