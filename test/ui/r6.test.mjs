import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium,webkit} from 'playwright-core';
import {Gateway} from '../../server/gateway.mjs';
import {Devices} from '../../server/devices.mjs';
import {DEFAULT_CONFIG} from '../../server/config.mjs';
import {readNames} from '../../server/workspaces.mjs';

for(const engine of [chromium,webkit])test('R6 '+engine.name(),async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'r6-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const devices=new Devices(dir),workspaceFile=path.join(dir,'workspaces.yaml');
 const calls=[];
 const config=JSON.parse(fs.readFileSync(DEFAULT_CONFIG));config.hostName='Leo';
 const actions={
  state:async()=>({agents:[],magic:[],inputV1:true,portable:{leo:true},workspace:{current:2,counts:[0,2],direct:Array(9).fill(true),count:9,step:true},dictate:{mode:'hold'}}),
  linkLost:async()=>{},run:async m=>{calls.push(m.phase);return {status:'dispatched',detail:{sent:m.phase==='press'?'start':'stop'}}}
 };
 const gw=await new Gateway({devices,actions,config,workspaceFile}).listen(0);
 const b=await engine.launch();
 t.after(async()=>{await b.close();await gw.close()});
 const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 p.setDefaultTimeout(3200);
 const root='http://localhost:'+gw.port+'/';
 const tap=sel=>p.locator(sel).tap();
 await p.goto(root+'r6#p='+devices.newCode());
 await p.waitForSelector('#check');gw.confirm(true);
 await tap('[data-lang="zh-CN"]');await tap('#done');
 await tap('[data-key="1"]');await tap('#names6');
 await p.locator('.edit6 input').nth(1).fill('开发 <A>');await tap('#save6');
 await p.waitForSelector('#save6',{state:'hidden'});
 assert.equal(readNames(workspaceFile).names[1],'开发 <A>');
 await p.reload();await p.waitForSelector('#app.live');await tap('[data-key="1"]');
 assert.equal(await p.locator('.space6.cur strong').textContent(),'开发 <A>');
  // A screen-off resumes the active workspace without replaying any action.
 await p.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
 });
 await p.waitForFunction(()=>!live);
 await p.evaluate(()=>{
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
 });
 await p.waitForFunction(()=>live);
 assert.equal(await p.evaluate(()=>mode),'ws');
 assert.equal(calls.length,0);
 await tap('#gear');await tap('[data-row="3"]');
 assert.equal(await p.locator('#hosts6 [aria-current] span').textContent(),'Leo');
 assert.equal(await p.locator('[data-path]').count(),0);
 await tap('#prefBack');await tap('[data-row="2"]');
 await p.waitForSelector('[data-path="usb"]');await tap('#pickHost6');await p.waitForSelector('#hosts6');
 await tap('#prefBack');await p.waitForSelector('[data-path="usb"]');await tap('#close');
 await tap('#gear');await tap('[data-row="0"]');await tap('[data-theme="warm"]:is(button)');await tap('#done6');await tap('#close');
 assert.equal(await p.locator('html').getAttribute('data-theme'),'warm');
 // Replay touch timestamps without depending on Playwright's frame stability timeout.
 const pair=async i=>p.evaluate(i=>{
  const el=document.querySelector('[data-key="'+i+'"]'),r=el.getBoundingClientRect();
  const at=performance.now();
  for(const offset of [0,180])for(const up of [0,1]){
   const evt=new PointerEvent(up?'pointerup':'pointerdown',{pointerId:7,button:0,bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2});
   Object.defineProperty(evt,'timeStamp',{value:at+offset+40*up});el.dispatchEvent(evt)
  }
  return [mode,magicPage]
 },i);
 assert.deepEqual(await pair(2),['magic',1]);
 assert.equal(await p.locator('.customTile').count(),9);
 await tap('#assign6');assert.equal(await p.locator('[data-opt]').count(),9);await tap('#close');
 assert.equal((await pair(3))[0],'keyboard');
 await tap('[data-key="0"]');
 await tap('[data-key="3"]');
 assert.ok(await p.isVisible('#touchRing'));
 await tap('[data-key="0"]');
 assert.deepEqual(calls,[]);
 await tap('[data-key="4"]');await p.waitForSelector('#mic6 svg');
 await tap('#mic6');await p.waitForSelector('#mic6 svg',{state:'hidden'});
 await p.locator('[data-key="4"]').click({delay:670});
 await p.waitForTimeout(2200);
 assert.deepEqual(calls,['press','release_held']);
 await p.locator('[data-key="4"]').click({delay:670});
 await p.waitForSelector('#voiceSign',{state:'hidden'});
 assert.deepEqual(calls,['press','release_held','press','release_held']);
 await p.evaluate(()=>{S.portable=null;S.voicePad=true;S.dictate.mode='dual';render()});
 await tap('[data-key="4"]');await p.waitForTimeout(150);assert.equal(calls.at(-1),'toggle');
 await p.locator('[data-key="4"]').click({delay:670});await p.waitForTimeout(150);
 assert.deepEqual(calls.slice(-2),['press','release_held']);
 await p.goto(root);await p.waitForSelector('#app.live');
 await tap('[data-key="1"]');assert.equal(await p.locator('#names6').count(),0);
 assert.deepEqual(errors,[]);
});
