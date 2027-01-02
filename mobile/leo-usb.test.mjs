import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {chromium} from 'playwright-core';
import crypto from 'node:crypto';
import {authMessage} from '../server/devices.mjs';
test('Leo USB confirmation, peer and WSS return share one Android identity',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:880,height:420}});
 p.setDefaultTimeout(5000);
 const root=new URL('build/android/assets/',import.meta.url);
 const html=fs.readFileSync(new URL('1.html',root),'utf8').replace('<head>','<head><meta name="nt9-fallback" content="1"><meta name="nt9-device-language" content="en"><meta name="nt9-device-theme" content="cool">');
 const url=fs.readFileSync(new URL('1.url',root),'utf8');
 const lan=new URL(fs.readFileSync(new URL('3.url',root),'utf8')).origin;
 const origin=new URL(url).origin;
 let requests=0,publicKey,approval;
 const errors=[],routes=[];
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 await p.addInitScript(()=>{window.NT9={post:()=>{}}});
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.request().method()==='HEAD'?r.fulfill({status:204,headers:{'x-nt9-enroll':'leo-v1','x-nt9-link':'fixture'}}):r.abort());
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
 await p.evaluate(()=>choose('wifi'));
 await p.waitForFunction(()=>live&&medium==='wifi');
 await p.reload();
 await p.waitForFunction(()=>live&&medium==='usb');
 assert.deepEqual(routes,['usb','wifi','usb']);assert.equal(requests,1);
 assert.deepEqual(errors,[]);
});
