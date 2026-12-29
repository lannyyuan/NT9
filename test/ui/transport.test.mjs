import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {Gateway} from '../../server/gateway.mjs';

// Serve the actual R6 page under a synthetic HTTPS origin. No real network or pairing.
for(const engine of [chromium,webkit])test(engine.name()+' R6 transport policy',async t=>{
 const gw=await new Gateway({config:{hostName:'Test'},actions:{leo:true,linkLost:async()=>{}}}).listen(0);
 t.after(()=>gw.close());
 gw.usbPort=9911;
 const html=await (await fetch(gw.origins[0]+'/r6/')).text();
 const b=await engine.launch();t.after(()=>b.close());
 const url='https://nt9.test/r6/';
 for(const scenario of ['empty','remembered','both','hidden','manual','protocol','desktop_unavailable','select','cancel','notify','discover','connect']){
  await t.test(scenario,async st=>{
   const p=await b.newPage({serviceWorkers:'block',viewport:{width:844,height:390}});
   st.after(()=>p.close());p.setDefaultTimeout(4000);
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const usb=['both','select'].includes(scenario);
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.pathname==='/nt9-link')return r.fulfill({status:usb?204:503,headers:{
     'Access-Control-Allow-Origin':new URL(url).origin,
     'Access-Control-Expose-Headers':'x-nt9-link','x-nt9-link':'test'}});
    if(u.hostname==='localhost')return r.fulfill({contentType:'text/html',body:'USB'});
    return r.fulfill({contentType:'text/html',body:html});
   });
   await p.addInitScript(({s,usb,stub})=>{
    // WebKit blocks HTTPS to HTTP loopback before Playwright can route it.
    // Substitute only the cable probe for policy tests. Chromium uses actual fetch.
    if(stub){
     const real=window.fetch;
     window.fetch=(u,init)=>String(u)==='http://localhost:9911/nt9-link'
      ?Promise.resolve(new Response(null,{status:usb?204:503,headers:{'x-nt9-link':'test'}})):real(u,init);
    }
    window.attempts=[];
    sessionStorage.setItem('nt9.manualWifi','yes');
    localStorage.setItem('nt9.blePeer','known');
    const d=new EventTarget();d.name='NT9 Leo';d.id='known';
    d.gatt={connect:()=>{attempts.push('BLE');return new Promise(()=>{})},disconnect(){}};
    if(s==='discover'||s==='connect'){
     d.gatt.connect=async()=>{
      attempts.push('BLE');
      if(s==='connect')throw Error('offline');
      return {getPrimaryService:async()=>{throw new DOMException('absent','NotFoundError')}};
     };
    }
    if(s==='notify'){
     const tx=new EventTarget();
     tx.startNotifications=async()=>{throw Error('transient')};
     d.gatt.connect=async()=>{attempts.push('BLE');return {getPrimaryService:async()=>({getCharacteristic:async()=>tx})}};
    }
    Object.defineProperty(navigator,'bluetooth',{value:{getDevices:async()=>['both','remembered','cancel','notify','discover','connect'].includes(s)?[d]:[]}});
    window.WebSocket=class{constructor(){attempts.push('LAN');this.readyState=0}close(){}};
   },{s:scenario,usb,stub:engine===webkit});
   await p.goto(url);
   await p.waitForSelector('#code');
   await p.evaluate(()=>saveId({device:'test'}));
   if(scenario==='hidden')await p.addInitScript(()=>Object.defineProperty(document,'hidden',{value:true,configurable:true}));
   await p.goto(url+'?paired=1#'+(scenario==='select'?'select':'wifi'));
   if(scenario==='hidden'){
    await p.waitForFunction(()=>!!ident);
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false});document.dispatchEvent(new Event('visibilitychange'))});
   }
   if(['notify','discover','connect'].includes(scenario)){
    await p.waitForFunction(()=>attempts.length>=4,null,{timeout:10000});
    await p.click('#btCancel');
    await p.waitForTimeout(200);
    assert.equal(await p.locator('#code').count(),0);
    assert.deepEqual(await p.evaluate(()=>attempts),Array(4).fill('BLE'));
   }else if(scenario==='both'){
    await p.waitForURL('http://localhost:9911/r6/#usb');
   }else if(['remembered','cancel'].includes(scenario)){
    await p.waitForSelector('#btCancel');
    if(scenario==='cancel')await p.click('#btCancel');
    assert.deepEqual(await p.evaluate(()=>attempts),['BLE']);
   }else{
    await p.waitForSelector('[data-path='+(usb?'usb':'ble')+'].suggest');
    assert.deepEqual(await p.evaluate(()=>attempts),[]);
    if(['manual','protocol','desktop_unavailable'].includes(scenario)){
     await p.click('[data-path=wifi]');
     assert.deepEqual(await p.evaluate(()=>attempts),['LAN']);
     if(scenario==='manual'){
      await p.evaluate(()=>ws.onclose());
      await p.waitForSelector('[data-path=ble].suggest');
      await p.evaluate(()=>window.dispatchEvent(new Event('online')));
     }else{
      await p.evaluate(reason=>ws.onmessage({data:JSON.stringify({type:'bye',reason})}),scenario);
      assert.match(await p.innerText('#routeStatus'),scenario==='protocol'?/interrupted/:/Desktop unavailable/);
      assert.equal(await p.locator('#code').count(),0);
      assert.ok(await p.evaluate(async()=>!!await loadId()));
     }
     assert.deepEqual(await p.evaluate(()=>attempts),['LAN']);
    }
   }
   assert.deepEqual(errors,[]);
  });
 }
});
