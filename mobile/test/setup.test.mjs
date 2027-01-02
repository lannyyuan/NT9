// Run after bundling ios and android. Use the actual CSP-protected pages but
// no host, radio, microphone or production storage.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright-core';

for(const [platform,engine,slot] of [['android',chromium,0],['ios',webkit,2]]){
 test(platform+' setup, enrollment, ready and upgrade',async t=>{
  const browser=await engine.launch();
  t.after(()=>browser.close());
  const errors=[];
  const prefs={language:'',theme:''};
  const read=(id,ext)=>readFileSync(new URL('../build/'+platform+'/assets/'+id+'.'+ext,import.meta.url),'utf8');
  const page=await browser.newPage({viewport:platform==='ios'?{width:844,height:390}:{width:720,height:360}});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.addInitScript(second=>{
   window.nt9DeviceLanguage=location.href===second?'zh-CN':'';
   window.nt9DeviceTheme=location.href===second?'warm':'';
   window.WebSocket=class extends EventTarget{close(){}};
   window.sent=[];
   window.NT9={post:s=>sent.push(JSON.parse(s))};
  },read(slot+1,'url'));
  await page.route('**/*',r=>{
   const url=r.request().url();
   if(url.endsWith('/nt9-link'))return r.fulfill({status:204,headers:{'x-nt9-link':'sim'}});
   for(const id of [slot,slot+1])if(url===read(id,'url')){
    const meta='<meta name="nt9-device-language" content="'+prefs.language+'"><meta name="nt9-device-theme" content="'+prefs.theme+'">';
    return r.fulfill({body:read(id,'html').replace('<head>','<head>'+meta),contentType:'text/html;charset=utf-8'});
   }
   return r.abort()
  });
  const check=async n=>{
   await page.waitForSelector('#nt9Setup[data-step="'+n+'"]');
   assert.ok(await page.evaluate(()=>sheet.scrollHeight<=sheet.clientHeight+1&&sheet.scrollWidth<=sheet.clientWidth+1));
  };
  await page.goto(read(slot,'url'));
  await check(1);
  assert.equal(await page.locator('[data-setup-lang]').count(),11);
  await page.click('[data-setup-lang="zh-CN"]');
  await page.click('#setupNext');
  await check(2);
  await page.click('[data-setup-theme=warm]');
  await page.evaluate(()=>{nativeActive(false);nativeActive(true)});
  await check(2);
  await page.click('#setupNext');
  await page.waitForSelector('[data-path='+(platform==='ios'?'ble':'usb')+'][aria-pressed=true]');
  assert.equal(await page.locator('#code').getAttribute('maxlength'),'4');
  assert.equal(await page.locator('[data-setup-lang]').count(),0);
  const sent=await page.evaluate(()=>window.sent);
  assert.ok(sent.some(([op,v])=>op==='deviceLanguage'&&v==='zh-CN'));
  assert.ok(sent.some(([op,v])=>op==='deviceTheme'&&v==='warm'));
  assert.ok(sent.every(([op])=>['ready','deviceLanguage','deviceTheme'].includes(op)));
  assert.equal(await page.evaluate(()=>nt9Setup.authenticated({hostOS:'macos'})),false);
  // Transport tests cover GATT and identity. Exercise the ready hook in isolation here.
  await page.evaluate(()=>{
   live=true;ident={device:'test'};conn='first';hostName='mac-M4';
   nt9Setup.authenticated({hostOS:null})
  });
  await check(4);
  assert.ok(await page.isDisabled('#setupStart'));
  await page.evaluate(()=>{live=false;nt9Setup.disconnected()});
  assert.equal(await page.locator('#setupStart').count(),0);
  await page.evaluate(()=>{live=true;conn='second';nt9Setup.authenticated({hostOS:'macos'})});
  await page.waitForSelector('[data-setup-os=macos][aria-pressed=true]');
  await page.click('[data-setup-os=linux]');
  await page.click('#setupStart');
  assert.deepEqual(await page.evaluate(()=>[sheet.hidden,mode,store.get('setup'),store.get('setupOS'),ident.device,hostName]),
   [true,'agent','1','linux','test','mac-M4']);
  await page.click('#gear');
  await page.click('[data-m2=general]');
  await page.click('#setupAgain');
  await check(1);
  await page.click('#setupNext');
  await page.click('#setupNext');
  await check(3);
  await page.click('#setupNext');
  await page.waitForSelector('[data-setup-os=linux][aria-pressed=true]');
  await page.click('#setupAdvanced');
  await page.waitForSelector('[data-m2=sound]');
  assert.ok(await page.evaluate(()=>!sent.some(([op])=>op==='micPermission')));

  // Legacy paired profile without a setup bit migrates without asking again.
  await page.evaluate(async()=>{await saveId(ident);localStorage.removeItem('nt9.setup')});
  await page.reload();
  await page.waitForFunction(()=>localStorage.getItem('nt9.setup')==='1');
  assert.deepEqual(await page.evaluate(()=>[ident.device,lang,theme]),['test','zh-CN','warm']);
  assert.equal(await page.locator('#nt9Setup').count(),0);
  // A second host inherits display preferences only. No OS or credentials cross origins.
  prefs.language='zh-CN';prefs.theme='warm';
  await page.goto(read(slot+1,'url'));
  await page.waitForSelector('#go');
  assert.equal(await page.locator('#code').isVisible(),platform!=='ios');
  assert.deepEqual(await page.evaluate(()=>[ident??null,lang,theme,store.get('setupOS',null)]),[null,'zh-CN','warm',null]);
  assert.deepEqual(errors,[]);
 })
}
