import {EventEmitter} from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { DEFAULT_CONFIG, ROOT } from '../../server/config.mjs';
import { Devices } from '../../server/devices.mjs';
import { Actions } from '../../server/actions.mjs';
import { Gateway } from '../../server/gateway.mjs';
import { FakeHelper } from '../fake-helper.mjs';
import { FakeMac } from '../fake-mac.mjs';

import {buildMic} from '../../server/mic.mjs';
import {execFileSync} from 'node:child_process';
import {X509Certificate,createHash} from 'node:crypto';
for(const pathName of ['USB','Wi-Fi','BLE'])test('Synthetic Opus over '+pathName,async st=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9mic-'));
 st.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 let tls;const args=[];
 if(pathName==='Wi-Fi'){
  execFileSync('openssl',['req','-newkey','rsa:2048','-nodes','-x509','-days','1','-subj','/CN=localhost','-keyout','key','-out','cert'],{cwd:dir,stdio:'ignore'});
  tls={key:fs.readFileSync(dir+'/key'),cert:fs.readFileSync(dir+'/cert')};
  const spki=new X509Certificate(tls.cert).publicKey.export({format:'der',type:'spki'});
  args.push('--ignore-certificate-errors-spki-list='+createHash('sha256').update(spki).digest('base64'));
 }
 const browser=await chromium.launch({args});st.after(()=>browser.close());
 const config=JSON.parse(fs.readFileSync(DEFAULT_CONFIG));config.hostName='Test';
 const helper=new FakeHelper(),devices=new Devices(dir),actions=new Actions(config,helper,undefined,{}, {mac:new FakeMac()});
 const gw=await new Gateway({config,devices,actions,tls,micBin:buildMic(path.join(ROOT,'.nt9'))}).listen(0);
 const page=await browser.newPage({viewport:{width:844,height:390}});page.setDefaultTimeout(6000);
 st.after(async()=>{await page.close();await gw.close()});
 page.on('pageerror',e=>console.log(e.message));
 await page.goto(gw.origins[0]+'/#p='+devices.newCode());await page.waitForSelector('#check');gw.confirm(true);
 assert.equal(await page.getAttribute('#setupMac','aria-pressed'),'true');
 if(pathName==='USB'){
  await page.click('#setupPhone');await page.click('[data-lang="en"]');
  assert.equal(await page.getAttribute('#setupPhone','aria-pressed'),'true');
  await page.evaluate(()=>{window.realSend=ws.send.bind(ws);ws.send=x=>{if(JSON.parse(x).op==='probe')micReply({event:'route',ok:false});else realSend(x)}});
  await page.click('#done');assert.match(await page.innerText('#micInfo'),/BlackHole/);
  await page.evaluate(()=>{ws.send=realSend});await page.click('#setupMac');await page.click('[data-lang="zh-CN"]');
 }
 if(pathName==='Wi-Fi'){
  await page.click('#setupPhone');
  await page.evaluate(()=>{window.realSend=ws.send.bind(ws);ws.send=x=>{if(JSON.parse(x).op==='probe')micReply({event:'route',ok:true});else realSend(x)}});
 }
 await page.click('#done');
 if(pathName==='Wi-Fi')await page.evaluate(()=>{ws.send=realSend});
 assert.equal(await page.evaluate(()=>store.get('phoneMic')),pathName==='Wi-Fi'?'1':'0');
 assert.equal(await page.evaluate(()=>!!mic),false);
 await page.waitForSelector('#app.live');
 if(pathName==='BLE'){
    const link=new EventEmitter();link.readyState=1;
    link.close=link.terminate=()=>{if(link.readyState===1){link.readyState=3;link.emit('close')}};
    st.after(()=>link.close());
    link.send=data=>page.evaluate(s=>window.notify(s),data).catch(()=>link.close());
    await page.exposeFunction('bleLine',s=>{
      if(s==='NT9/1')gw.open(link,'nt9:ble:v1');
      else link.emit('message',s,false);
    });
    await page.evaluate(()=>{
      const d=new EventTarget(),tx=new EventTarget();d.id='trusted';
      window.picks=0;
      Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{picks++;throw Error()}}});
      window.notify=s=>{tx.value=new TextEncoder().encode(s+'\n');tx.dispatchEvent(new Event('characteristicvaluechanged'))};
      let buf='';tx.startNotifications=async()=>{};
      tx.writeValueWithResponse=async b=>{buf+=new TextDecoder().decode(b);if(buf.endsWith('\n')){const line=buf.trim();buf='';await window.bleLine(line)}};
      d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>tx})}),disconnect(){}};
      btDevice=d;store.set('blePeer',d.id);store.set('preferBLE','0');
    });
    for(const w of gw.wss.clients)w.terminate();
    await page.waitForFunction(()=>live&&medium==='ble',null,{timeout:4000});
    assert.equal(gw.active.origin,'nt9:ble:v1');

 }
 await page.evaluate(()=>{
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=window.synth=new AudioContext(),osc=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
   osc.connect(dest);osc.start();window.fake=dest.stream;return dest.stream
  }});
 });
 await page.click('#gear');await page.click('#soundDetails');await page.click('#micTest');
 await page.waitForTimeout(2000);
 const stats=await page.evaluate(()=>[mic?.n,mic?.peak,document.querySelector('#micInfo')?.innerText]);
 console.log(pathName,stats);assert(stats[2].startsWith(pathName));assert(stats[0]>=(pathName==='BLE'?20:45)&&stats[1]>0);
 await page.waitForFunction(()=>!mic);await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>fake.active),false);
 assert(!gw.active.mic);assert.deepEqual(helper.effects(),[]);
 await page.click('#micTest');await page.waitForFunction(()=>mic?.n>0);
 gw.active.ws.close();await page.waitForFunction(()=>!mic&&!fake.active);
 assert.deepEqual(helper.effects(),[]);

});
