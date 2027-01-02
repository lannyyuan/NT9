import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {chromium} from 'playwright-core';
import crypto from 'node:crypto';
import {authMessage} from '../server/devices.mjs';
test('Leo USB removal, duplicate clicks, lost challenge, old timers and fallback',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:880,height:420}});
 p.setDefaultTimeout(5000);
 const root=new URL('build/android/assets/',import.meta.url);
 const html=fs.readFileSync(new URL('1.html',root),'utf8').replace('<head>','<head><meta name="nt9-fallback" content="1"><meta name="nt9-device-language" content="en"><meta name="nt9-device-theme" content="cool">');
 const url=fs.readFileSync(new URL('1.url',root),'utf8');
 const lan=new URL(fs.readFileSync(new URL('3.url',root),'utf8')).origin;
 const origin=new URL(url).origin;
 let requests=0,publicKey,approval,plugged=true;
 const errors=[],routes=[];
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 await p.addInitScript(()=>{window.NT9={post:()=>{}}});
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.request().method()==='HEAD'&&plugged?r.fulfill({status:204,headers:{'x-nt9-enroll':'leo-v1','x-nt9-link':'fixture'}}):r.abort());
 await p.routeWebSocket('**/*',socket=>{
  const u=new URL(socket.url()),usb=u.protocol==='ws:';
  const nonce=crypto.randomUUID(),send=m=>socket.send(JSON.stringify({v:1,...m}));
  socket.onMessage(line=>{
   const m=JSON.parse(line);
   if(m.type==='pair'){
    assert.equal(m.usbEnroll,1);assert.equal(m.code,'');assert.ok(usb);
    requests++;publicKey=crypto.createPublicKey({key:Buffer.from(m.key,'base64'),type:'spki',format:'der'});
    approval=()=>send({type:'paired',device:'fixture'});send({type:'pair_wait'});
   }
   if(m.type==='auth'){
    if(!usb)assert.equal(u.pathname,'/ws/return');
    const source=usb?origin:origin+'>'+lan;
    assert.equal(m.device,'fixture');
    assert.ok(crypto.verify('sha256',Buffer.from(authMessage(source,nonce,m.device)),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(m.sig,'base64')));
    routes.push(usb?'usb':'wifi');
    send({type:'ready',host:'NT9 · Leo',conn:'test',usbPeer:usb?'00:11:22:33:44:55':undefined,timing:{},state:{portable:{leo:true,step:true},agents:[],magic:[],inputV1:true,voicePad:true,workspace:{current:2,counts:[0,2],direct:Array(9).fill(true),count:9,step:true},dictate:{mode:'hold'}}});
   }
   if(m.type==='ping')send({type:'pong'});
  });
  setTimeout(()=>send({type:'challenge',nonce,usbTag:'fixture'}),40);
 });
 await p.goto(url);await p.waitForSelector('#check');assert.equal(requests,1);
 await p.waitForTimeout(250);assert.deepEqual(routes,[]);approval();
 await p.waitForFunction(()=>live&&medium==='usb');
 await p.waitForSelector('#setupStart');
 await p.click('#setupStart');
 assert.equal(await p.evaluate(()=>store.get('blePeer')),'00:11:22:33:44:55');

 await p.evaluate(()=>advanced('link'));
 await p.waitForSelector('.m2 [data-path=usb].on');
 await p.evaluate(()=>{
   // Drive the packaged radio bridge with a simulated notify stream, no real radios.
   let buffer='';window.calls=0;
   window.NT9.post=message=>{
    const [op,arg,tag]=JSON.parse(message);
    const emit=(kind,data)=>setTimeout(()=>window.radioEvent(kind,data,Number(tag)),5);
    const frame=m=>{
     const bytes=new TextEncoder().encode(JSON.stringify({v:1,...m})+'\n');
     for(let i=0;i<bytes.length;i+=40)emit('data',btoa(String.fromCharCode(...bytes.slice(i,i+40))));
    };
    if(op==='connect'){window.calls++;emit('ok','00:11:22:33:44:55')}
    if(op==='notify')emit('ok','');
    if(op==='write'){
     emit('ok','244');
     buffer+=atob(arg);
     if(!buffer.endsWith('\n'))return;
     let line=buffer.trim();buffer='';
     if(line==='NT9/1'&&window.calls===1)return; if(line==='NT9/1')frame({type:'challenge',nonce:'test',blePayload:244});
     else if(JSON.parse(line).type==='auth'){
      window.testReady=()=>frame({type:'ready',host:'NT9 · Leo',conn:'fixture',timing:{},state:{portable:{leo:true,step:true},agents:[],magic:[],recall:{}}});
     }else if(JSON.parse(line).type==='ping')frame({type:'pong'});
    }
   };
 });
 await p.evaluate(()=>{
   store.set('autoTransport','0');nt9LeoUnplug();
   if(!live||medium!=='usb')throw Error('manual USB overridden');
   store.set('autoTransport','1');
 });
 plugged=false;
 await p.evaluate(()=>{nt9LeoUnplug();nt9LeoUnplug()});
 await p.waitForFunction(()=>window.calls===1&&medium==='ble');
 await p.evaluate(()=>{choose('ble');choose('ble')});
 await p.waitForTimeout(250);
 assert.equal(await p.evaluate(()=>window.calls),1);
 await p.waitForFunction(()=>!!window.testReady,null,{timeout:7000});assert.equal(await p.evaluate(()=>window.calls),2);
 assert.equal(await p.locator('#pingM2').isDisabled(),true);
 assert.equal(await p.locator('[data-path=wifi].on').count(),0);
 await p.evaluate(()=>window.testReady());
 await p.waitForSelector('.m2 [data-path=ble].on');
 assert.equal(await p.locator('#pingM2').isDisabled(),false);
 assert.match(await p.locator('.m2 header small').innerText(),/BLE/);
 assert.equal(await p.evaluate(()=>live&&medium==='ble'),true);
 await p.evaluate(()=>{const deliver=ws.onmessage;detach();deliver({data:JSON.stringify({type:'ready',host:'NT9 · Leo',conn:'stale',state:{portable:{leo:true}}})})});
 assert.equal(await p.locator('#pingM2').isDisabled(),true);
 assert.equal(await p.locator('[data-path].on').count(),0);
 await p.evaluate(()=>choose('wifi'));
 await p.waitForFunction(()=>live&&medium==='wifi');
 await p.evaluate(()=>nt9LeoUnplug());
 assert.equal(await p.evaluate(()=>live&&medium==='wifi'),true);
 assert.equal(await p.evaluate(()=>window.calls),2);
 assert.deepEqual(errors,[]);
});
