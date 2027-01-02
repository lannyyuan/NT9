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
for(const engine of [chromium,webkit])test(engine.name()+' packaged R6',async t=>{
 const dir=fs.mkdtempSync(root+'fixture-');
 const devices=new Devices(dir),calls=[];
 const config=JSON.parse(fs.readFileSync(DEFAULT_CONFIG));config.hostName='mac-M4';
 const actions={
  state:async()=>({agents:[],magic:[],inputV1:true,voicePad:true,workspace:{current:2,counts:[0,2],direct:Array(9).fill(true),count:9,step:true},dictate:{mode:'hold'}}),
  linkLost:async()=>{},run:async m=>{calls.push(m.phase??m.action);return {status:'dispatched',detail:{sent:m.phase==='press'?'start':'stop'}}}
 };
 const gw=await new Gateway({devices,actions,config}).listen(0);
 t.after(async()=>{await gw.close();fs.rmSync(dir,{recursive:true,force:true})});
 const b=await engine.launch();t.after(()=>b.close());
 const page=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.setDefaultTimeout(5000);
 const sockets=[];
 page.on('websocket',s=>sockets.push(s.url()));
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150))});
 const url='http://localhost:'+gw.port+'/r6/';
 const html=fs.readFileSync(root+'android/assets/0.html','utf8')
   .replace('http://localhost:9910 ws://localhost:9910','http://localhost:'+gw.port+' ws://localhost:'+gw.port).replace('nt9-usb" content="9910','nt9-usb" content="'+gw.port);
 const original=gw.page.bind(gw);
 gw.page=(req,res)=>req.url==='/r6/'?res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html):original(req,res);
 await page.goto(url);
 await page.waitForSelector('[data-path=usb][aria-pressed="true"]');
 await page.fill('#code',devices.newCode());await page.click('#go');
 await page.waitForSelector('#check');gw.confirm(true);
 await page.waitForSelector('#app.live');
 await page.reload();await page.waitForSelector('#app.live');
 assert.equal(await page.locator('#keys [data-key]').count(),5);
 await page.evaluate(()=>{window.nativeKey(1,true);window.nativeKey(1,false)});
 assert.equal(await page.evaluate(()=>mode),'ws');
 await page.evaluate(()=>{window.nativeKey(4,true);window.nativeKey(4,true)});
 await page.waitForTimeout(400);
 await page.evaluate(()=>window.nativeKey(-1,false));
 await page.waitForTimeout(400);
 assert.deepEqual(calls,['press','release_held']);
 await page.evaluate(()=>{window.nativeKey(4,true);window.nativeKey(4,false)});
 await page.waitForTimeout(300);
 assert.deepEqual(calls,['press','release_held','press','release_held']);
 // Losing foreground during a hold must detach, even without a DOM visibility event.
 await page.evaluate(()=>window.nativeKey(4,true));
 await page.waitForTimeout(220);
 assert.equal(await page.evaluate(()=>{
  window.nativeActive(false);
  window.nativeKey(4,true);
  window.dispatchEvent(new Event('online'));
  return !live&&!press&&!ws&&paused;
 }),true);
 await page.waitForTimeout(150);
 assert.equal(gw.active,null);
 await page.evaluate(()=>{window.nativeActive(true);window.nativeActive(true)});
 await page.waitForFunction(()=>live&&medium==='usb');
 assert.equal(sockets.length,3);
 assert.equal(await page.evaluate(()=>{
  const messages=[];
  window.NT9={post:m=>messages.push(JSON.parse(m))};
  advanced('display');
  const b=document.querySelector('#dedicated');
  b.click();
  const off=b.getAttribute('aria-pressed');
  b.click();
  closeSheet();
  return off==='false'&&messages.map(a=>a.slice(0,2).join(':')).join(',')==='dedicated:0,dedicated:1';
 }),true);
 // Exercise the real BLE challenge, signature and return logic with only the
 // radio replaced. Deny the USB probe until it is explicitly restored below.
 let cable=false,received='',socket,opens=0;
 let enabled=true,currentToken,radioGateway=gw;
 const previous=gw.page;
 gw.page=(req,res)=>req.url==='/nt9-link'&&!cable?res.writeHead(503).end():previous(req,res);
 await page.exposeFunction('gatt',encoded=>{
  const [op,arg,token]=JSON.parse(encoded);
  if(['hostReady','hostFailed','micStage','micActive','leoPhase'].includes(op))return;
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
 const startBLE=()=>page.evaluate(()=>{
  window.NT9={post:async m=>{
   const token=JSON.parse(m)[2],v=await window.gatt(m);
   if(v!==undefined)window.radioEvent(v===null?'lost':'ok',v,token);
  }};
  return choose('ble');
 });
 await startBLE();
 await page.waitForFunction(()=>live&&medium==='ble');
 assert.equal(gw.active.origin,'nt9:ble:v1');
 cable=true;
 // Android probeHost sends this event after verifying a new cable.
 await page.evaluate(()=>window.nt9LeoCable());
 await page.waitForFunction(()=>live&&medium==='usb');
 cable=false;
 gw.active.ws.terminate();
 await page.waitForFunction(()=>live&&medium==='ble');
 assert.equal(opens,2);
 await page.evaluate(()=>{
  window.radioEvent('lost','',generation-1);
  window.radioEvent('data','not-base64',generation-1);
 });
 assert.ok(await page.evaluate(()=>live&&medium==='ble'));
 await page.evaluate(()=>window.nativeActive(false));
 await page.waitForFunction(()=>!radio&&!ws);
 await page.evaluate(()=>window.nativeActive(true));
 await page.waitForFunction(()=>live&&medium==='ble');
 assert.equal(opens,3);
 cable=true;
 // Android probeHost sends this event after verifying a new cable.
 await page.evaluate(()=>window.nt9LeoCable());
 await page.waitForFunction(()=>live&&medium==='usb');
 // Drop just the reverse mapping while leaving the original socket alive.
 cable=false;
 await page.waitForFunction(()=>live&&medium==='ble');
 assert.equal(opens,4);
 // Lose GATT, including the original adapter connection. A stale OK must
 // not complete the next connect. The ON edge interrupts retry backoff.
 enabled=false;
 currentToken=null;socket.close();
 await page.evaluate(()=>window.radioEvent('lost','',generation));
 await page.waitForFunction(()=>!ws&&bleRetries>=2);
 enabled=true;
 await page.evaluate(()=>{window.nativeRadioOn();window.nativeRadioOn()});
 await page.waitForFunction(()=>live&&medium==='ble').catch(async e=>{
  console.log('adapter recovery',opens,await page.evaluate(()=>({paused,parked,medium,bleRetries,generation,stage:ws?.stage,live})));
  throw e;
 });
 const oldTag=gw.usbTag;
 gw.usbTag='new-instance';
 assert.notEqual(oldTag,gw.usbTag);
 gw.bye(gw.active,'shutdown');
 await page.waitForFunction(()=>!live);
 cable=true;
 // Android probeHost sends this event after verifying a new cable.
 await page.evaluate(()=>window.nt9LeoCable());
 await page.waitForFunction(()=>live&&medium==='usb');
 assert.equal(await page.evaluate(()=>usbTag),'new-instance');
 for(const reason of ['desktop_unavailable','host_unavailable','idle','shutdown']){
  const previousConn=gw.active.id;
  gw.bye(gw.active,reason);
  await page.waitForFunction(id=>live&&conn!==id&&medium==='usb',previousConn);
 }
 assert.ok(sockets.every(s=>s==='ws://localhost:'+gw.port+'/ws'));
 const result=await page.evaluate(async()=>{
  const bytes=[],events=[];
  window.NT9={post:msg=>{
   const [op,data]=JSON.parse(msg);
   if(op==='close')return;
   if(op==='write')bytes.push(atob(data));
   queueMicrotask(()=>window.radioEvent('ok',op==='connect'?'mock':'23'));
  }};
  const link=new BluetoothLink(peer(''));
  link.onmessage=e=>events.push(JSON.parse(e.data).msg);
  await new Promise(r=>setTimeout(r,50));
  link.payload=244;
  link.send('x'.repeat(77));
  await link.queue;
  const raw=te.encode('{"msg":"主机"}\n');
  for(const byte of raw)window.radioEvent('data',b64([byte]));
  link.close();
  return [bytes.join(''),events];
 });
 assert.deepEqual(result,['NT9/1\n'+'x'.repeat(77)+'\n',['主机']]);
 await page.click('#gear');await page.waitForSelector('.m2');
 await page.click('#pickHost6');assert.match(await page.innerText('#hosts6'),/Leo/);
 assert.deepEqual(await page.evaluate(()=>{
  const out=[];
  window.NT9={post:m=>out.push(JSON.parse(m).slice(0,2))};
  nativeHost('https://invalid.example','select');
  document.querySelector('[data-host6="1"]').click();
  return out;
 }),[['host','1']]);
 // Independent Leo registry, using the exact portable host ready fields.
 const leoDir=fs.mkdtempSync(root+'leo-fixture-');
 const leoDevices=new Devices(leoDir);
 const leo=await new Gateway({devices:leoDevices,config:{...config,hostName:'NT9 · Leo'},
  actions:{...actions,state:async()=>({...await actions.state(),portable:{leo:true}})}}).listen(0);
 t.after(async()=>{await leo.close();fs.rmSync(leoDir,{recursive:true,force:true})});
 const leoHTML=fs.readFileSync(root+'android/assets/1.html','utf8')
   .replace('http://localhost:9911 ws://localhost:9911','http://localhost:'+leo.port+' ws://localhost:'+leo.port)
   .replace('nt9-usb" content="9911','nt9-usb" content="'+leo.port);
 const leoPage=leo.page.bind(leo);
 let leoCable=true;
 leo.page=(req,res)=>req.url==='/nt9-link'&&!leoCable?res.writeHead(503).end():req.url==='/r6/'?res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(leoHTML):leoPage(req,res);
 const leoURL='http://localhost:'+leo.port+'/r6/';
 await page.goto(leoURL);await page.waitForSelector('[data-path=usb][aria-pressed="true"]');await page.fill('#code',leoDevices.newCode());await page.click('#go');
 await page.waitForSelector('#check');leo.confirm(true);await page.waitForSelector('#app.live');
 radioGateway=leo;
 leoCable=false;
 await startBLE();
 await page.waitForFunction(()=>live&&medium==='ble');
 assert.equal(leo.active.origin,'nt9:ble:v1');
 assert.equal(await page.evaluate(()=>store.get('blePeer')),'leo-mock');
 await page.evaluate(()=>window.nativeActive(false));
 await page.waitForFunction(()=>!ws);
 await page.evaluate(()=>window.nativeActive(true));
 await page.waitForFunction(()=>live&&medium==='ble');
 leoCable=true;
 await page.evaluate(()=>window.nt9LeoCable());
 await page.waitForFunction(()=>live&&medium==='usb');
 for(let i=0;i<12;i++){
  const fromLeo=i%2===0;
  await page.waitForSelector('#app.live');
  assert.equal(await page.evaluate(()=>hostName),fromLeo?'NT9 · Leo':'mac-M4');
  assert.equal(await page.evaluate(()=>store.get('blePeer')),fromLeo?'leo-mock':'mock');
  assert.deepEqual(await page.evaluate(()=>{
   const out=[];
   window.NT9={post:m=>out.push(JSON.parse(m).slice(0,2))};
   const target=nativePeers()[0].origin;
   nativeHost(target,'select');nativeHost(target,'select');
   return out;
  }),[['host',fromLeo?'0':'1']]);
  await page.goto(fromLeo?url:leoURL);
 }
 // A misrouted ready must never activate the controller, even if a fixture
 // presents the correct credentials but the other host's capabilities.
 await page.waitForSelector('#app.live');
 leo.config.hostName='mac-M4';
 await page.reload();await page.waitForSelector('#sheet .opts');
 assert.ok(await page.evaluate(()=>!live&&parked&&!ws&&!!ident));
 leo.config.hostName='NT9 · Leo';
 await page.reload();await page.waitForSelector('#app.live');
 assert.ok(sockets.every(s=>[gw.port,leo.port].some(port=>s==='ws://localhost:'+port+'/ws')));
 const ios=fs.readFileSync(root+'ios/assets/2.html','utf8');
 const lan=fs.readFileSync(root+'ios/assets/2.url','utf8');
 await page.route(lan,r=>r.fulfill({body:ios,contentType:'text/html; charset=utf-8'}));
 await page.goto(lan);await page.waitForSelector('#go');
 assert.equal(await page.locator('[data-path=usb]').count(),0);
 assert.equal(await page.locator('[data-path=wifi]').count(),1);
 // The iOS profile has no cable. Returning from background may only
 // request an authenticated BLE peer. No LAN WebSocket may be opened.
 const before=sockets.length;
 const iosCalls=await page.evaluate(async()=>{
  const out=[];
  window.webkit={messageHandlers:{nt9:{postMessage:m=>out.push(JSON.parse(m).slice(0,2))}}};
  window.nativeActive(false);
  ident={device:'fixture'};
  store.set('blePeer','saved-peer');
  window.nativeActive(true);
  await new Promise(r=>setTimeout(r,100));
  window.nativeActive(false);
  window.nativeActive(true);
  await new Promise(r=>setTimeout(r,100));
  window.nativeActive(false);
  return out;
 });
 assert.deepEqual(iosCalls,[['connect','saved-peer'],['close',''],['connect','saved-peer'],['close','']]);
 assert.equal(sockets.length,before);
 assert.deepEqual(errors,[]);
});
