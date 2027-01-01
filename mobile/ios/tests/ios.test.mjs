import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {webkit} from 'playwright-core';

const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const audio = read('../../shared/PhoneAudio.js');
for (const [id,ble] of [[2,'NT9'],[3,'NT9 Leo'],[4,'NT9-I']]) {
  const asset = ext => read('../../build/ios/assets/'+id+'.'+ext);
  const html = asset('html'), url = asset('url');
  test(ble+' packaged profile and CSP',()=>{
    const origin = new URL(url);
    assert.equal(origin.protocol,'https:');
    assert.ok(html.includes('name="nt9-ble" content="'+ble+'"'));
    assert.ok(html.includes('new NativeLAN()'));
    assert.equal(html.match(/connect-src ([^"]+)/)[1],"'none'");
    for (const tag of ['script','style']) {
      const body = html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
      assert.ok(html.includes(tag+"-src 'sha256-"+createHash('sha256').update(body).digest('base64')+"'"));
    }
  });
  test(ble+' offline WebKit lifecycle, audio and manual LAN',async t=>{
    const browser=await webkit.launch();
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:724,height:354},offline:true});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',r=>r.request().url()===url ?
      r.fulfill({body:html,contentType:'text/html; charset=utf-8'}) : r.abort());
    await page.addInitScript(()=>{
      window.calls=[];window.lan=[];
      window.webkit={messageHandlers:{nt9:{postMessage:m=>calls.push(JSON.parse(m))}}};
      window.WebSocket=class {constructor(url){lan.push(url)}close(){}};
      window.AudioEncoder=undefined;
    });
    await page.goto(url);
    await page.waitForSelector('#go');
    await page.evaluate(audio);
    assert.equal(await page.locator('[data-path=usb]').count(),0);
    const result=await page.evaluate(async()=>{
      const delay=()=>new Promise(r=>setTimeout(r,80));
      nativeActive(false);
      ident={device:'offline'};
      store.set('blePeer','F030B2A0-8948-460B-A09A-F7E590C807B0');
      nativeActive(true);await delay();
      const first=calls.find(x=>x[0]==='connect')[2];
      radioEvent('lost','',first);
      await new Promise(r=>setTimeout(r,950));
      radioEvent('ok','stale',first);
      nativeActive(false);nativeActive(true);await delay();
      nativeActive(false);
      return {ops:calls.map(x=>x[0]),ids:calls.filter(x=>x[0]==='connect').map(x=>x[1]),lan};
    });
    assert.deepEqual(result.lan,[]);
    assert.deepEqual(result.ops,['ready','connect','connect','close','connect','close']);
    assert.deepEqual(result.ids,Array(3).fill('F030B2A0-8948-460B-A09A-F7E590C807B0'));
    await page.evaluate(async()=>{
      store.set('blePeer','');btDevice=null;medium='wifi';
      nativeActive(true);
      await new Promise(r=>setTimeout(r,80));
      advanced('link');document.querySelector('[data-path=wifi]').click();
      live=true;store.set('phoneMic','1');sheetWelcome();
    });
    assert.deepEqual(await page.evaluate(()=>lan),[]);assert.equal(await page.evaluate(()=>calls.filter(x=>x[0]==='lanOpen').length),1);
    assert.equal(await page.locator('#setupPhone').isDisabled(),true);
    assert.equal(await page.evaluate(()=>store.get('phoneMic')),'1');
    assert.deepEqual(errors,[]);
  });
}
