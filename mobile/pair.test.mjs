import test from 'node:test';
import {EventEmitter} from 'node:events';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium,webkit} from 'playwright-core';
import {Gateway} from '../server/gateway.mjs';
import {Devices} from '../server/devices.mjs';
import {DEFAULT_CONFIG} from '../server/config.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('./build/',import.meta.url));
const hosts=['mac-M4','NT9 · Leo','Mac-Intel'];
for(const [platform,engine,slots] of [['iOS',webkit,[2,3,4]],['Android',chromium,[0,1,4]]])
for(const [index,slot] of slots.entries())test(hosts[index]+' '+platform+' first BLE enrollment',async t=>{
 const android=platform==='Android',host=hosts[index];
 const assets=root+platform.toLowerCase()+'/assets/';
 const dir=fs.mkdtempSync(root+'fixture-');
 const devices=new Devices(dir),calls=[];
 const config=JSON.parse(fs.readFileSync(DEFAULT_CONFIG));config.hostName=host;
 const actions={
  state:async()=>({...(index===1?{portable:{leo:true,step:true}}:{}),agents:[],magic:[],inputV1:true,voicePad:true,workspace:{current:2,counts:[0,2],direct:Array(9).fill(true),count:9,step:true},dictate:{mode:'hold'}}),
  linkLost:async()=>{},run:async m=>{calls.push(m.phase??m.action);return {status:'dispatched',detail:{sent:m.phase==='press'?'start':'stop'}}}
 };
 const gw=await new Gateway({devices,actions,config}).listen(0);
 t.after(async()=>{await gw.close();fs.rmSync(dir,{recursive:true,force:true})});
 const b=await engine.launch();t.after(()=>b.close());
 const page=await b.newPage({viewport:{width:728,height:369},hasTouch:true});
 page.setDefaultTimeout(9000);
 const sockets=[];
 page.on('websocket',s=>sockets.push(s.url()));
 if(page.routeWebSocket)await page.routeWebSocket('**/*',s=>{sockets.push(s.url());return s.close()});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150))});
 let received='',socket,opens=0;
 let enabled=true,currentToken,radioGateway=gw;
 await page.exposeFunction('gatt',encoded=>{
  const [op,arg,token]=JSON.parse(encoded);
  if(op==='host'||op==='hostReady'||op==='hostFailed'){calls.push([op,arg]);return}
  if(op==='connect'){
   currentToken=token;received='';opens++;const address=radioGateway===gw?'mock':'leo-mock';
   if(arg)assert.equal(arg,address);
   return enabled?address:null;
  }
  if(token!==currentToken)return;
  if(op==='close'){socket?.close();return}
  if(op==='notify')return '';
  const chunk=Buffer.from(arg,'base64');
  assert.ok(chunk.length<=23);
  received+=chunk.toString();
  while(received.includes('\n')){
   const n=received.indexOf('\n'),line=received.slice(0,n);received=received.slice(n+1);
   if(line==='NT9/1'){
    socket=Object.assign(new EventEmitter(),{
     readyState:1,transport:'ble',blePayload:128,
     send(s){page.evaluate(([data,ticket])=>window.radioEvent('data',data,ticket),[Buffer.from(s+'\n').toString('base64'),token]).catch(()=>{})},
     close(){this.readyState=3;this.emit('close')},terminate(){this.close()}
    });
    radioGateway.open(socket,'nt9:ble:v1');
   }else socket.emit('message',line,false);
  }
  return '23';
 });
 const urls=new Map(slots.map(n=>[n,fs.readFileSync(assets+n+'.url','utf8')]));
 const url=urls.get(slot),probes=[];
 const usbOrigins=android?[0,1].map(n=>new URL(urls.get(n)).origin):[];
 await page.route('**/*',r=>{
  const req=r.request(),target=req.url();
  if(req.method()==='HEAD'&&usbOrigins.some(origin=>target===origin+'/nt9-link')){
   probes.push(target);
   return r.fulfill({status:503,body:''});
  }
  const n=slots.find(s=>urls.get(s)===target);
  if(n===undefined||req.method()!=='GET')return r.abort();
  let html=fs.readFileSync(assets+n+'.html','utf8');
  // Main.java encodes the previous slot plus one before the bundled script
  // runs. In particular, returning to Android slot zero must remain possible.
  if(android)html=html.replace('<head>','<head><meta name="nt9-fallback" content="'+(n===slot?0:slot+1)+'">');
  return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
 });
 await page.addInitScript(({android,home,slot})=>{
  const post=async m=>{
   const token=JSON.parse(m)[2],v=await window.gatt(m);
   if(v!==undefined)window.radioEvent(v===null?'lost':'ok',v,token);
  };
  if(android)window.NT9={post};
  else{
   window.nt9FallbackSlot=location.origin===home?0:slot;
   window.webkit={messageHandlers:{nt9:{postMessage:post}}};
  }
 },{android,home:new URL(url).origin,slot});
 await page.goto(url);
 await page.waitForSelector('.m2 #go');
 assert.equal(await page.locator('.langs').count(),0);
 await page.click('[data-m2=display]');
 await page.waitForSelector('.langs');
 await page.click('[data-m2=link]');
 if(slot===4&&android)assert.equal(await page.locator('[data-path=wifi]').count(),0);
 else if(android)assert.equal(await page.locator('[data-path=wifi]').count(),1);
 else await page.click('[data-path=wifi]');
 if(android)assert.equal(await page.locator('[data-path=usb]').count(),slot===4?0:1);
 await page.click('[data-path=ble]');
 assert.equal(await page.locator('[data-path=ble]').getAttribute('aria-pressed'),'true');
 if(!android&&process.env.NT9_PREVIEW)await page.screenshot({path:process.env.NT9_PREVIEW});
 assert.equal(await page.getAttribute('#code','inputmode'),'numeric');
 assert.equal(await page.getAttribute('#code','maxlength'),'4');
 if(!android)await page.click('#manualPair');
 await page.fill('#code','a123');await page.click('#go');
 assert.equal(opens,0);
 await page.fill('#code','0000');await page.click('#go');
 await page.waitForFunction(()=>document.querySelector('#code')?.value==='');
 assert.equal(gw.waiting,null);
 const code=devices.newCode({allowBLE:true});
 assert.match(code,/^[0-9]{4}$/);
 if(android)await page.click('[data-path=ble]');
 if(slot===4&&!android)await page.click('#manualPair');
 if(slot===4)await page.fill('#code',code);
 else assert.equal(await page.inputValue('#code'),'');
 await page.click('#go');
 await page.waitForSelector('#check');
 assert.equal(await page.textContent('#check'),gw.waiting.check);
 assert.equal(gw.active,null);gw.confirm(true);
 await page.waitForFunction(()=>live&&medium==='ble');
 assert.equal(gw.active.origin,'nt9:ble:v1');
 assert.equal(await page.evaluate(()=>sheet.hidden && mode==='agent' && !document.querySelector('#done')),true);
 assert.deepEqual(calls,[['hostReady',String(slot)]]);
 await page.evaluate(()=>setMode('magic'));
 for(let i=0;i<3;i++){
  await page.evaluate(()=>window.radioEvent('lost','',generation));
  assert.deepEqual(await page.evaluate(()=>[live,sheet.hidden,mode,!!document.querySelector('#btTitle')]),[false,true,'magic',false]);
  await page.waitForFunction(()=>live&&medium==='ble');
  assert.equal(await page.evaluate(()=>mode),'magic');
  assert.equal(gw.active.origin,'nt9:ble:v1');
 }
 assert.equal(opens,5);
 assert.equal(devices.list.length,1);
 // Simulate native profile navigation with separate browser origins. One
 // destination is new, one remembers a peer that has gone out of range.
 const peers=slots.filter(i=>i!==slot);
 const original=gw.active.device.id;
 for(const [i,target] of peers.entries()){
  await page.evaluate(()=>advanced('link'));
  await page.click('#pickHost6');
  await page.click('[data-host6="'+(i+1)+'"]');
  assert.deepEqual(calls.at(-1),['host',String(target)]);
  enabled=false;
  await page.goto(urls.get(target));
  await page.waitForSelector('#go');
  assert.ok(await page.evaluate(()=>!!window.nt9FallbackSlot));
  const before=opens;
  if(i===0){
   if(android)await page.click('[data-path=ble]');
   await page.click('#go');
  }else{
   await page.evaluate(async()=>{
    await saveId({device:'offline'});
    store.set('blePeer','mock');
   });
   await page.reload();
  }
  const stays=!android||target===1;
  if(stays){
   await page.waitForFunction(()=>!live&&!leaving&&!ws);
   assert.equal(await page.evaluate(()=>leaving),false);
   assert.equal(page.url(),urls.get(target));
  }else{
   await page.waitForFunction(()=>leaving);
   assert.equal(calls.at(-1)[0],'hostFailed');
  }
  assert.ok(opens>=before+1);
  // Return manually and check that the original identity is still usable.
  enabled=true;
  const start=probes.length;
  await page.goto(url);
  await page.waitForFunction(()=>live&&medium==='ble');
  if(android&&slot!==4)assert.equal(probes[start],new URL('/nt9-link',url).href);
  else assert.equal(probes.length,start);
  assert.deepEqual(calls.at(-1),['hostReady',String(slot)]);
  assert.equal(gw.active.device.id,original);
  assert.equal(devices.list.length,1);
  assert.equal(await page.locator('#code').count(),0);
 }
 assert.deepEqual(sockets,[]);assert.deepEqual(errors,[]);
});
