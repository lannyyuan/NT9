import {EventEmitter} from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { DEFAULT_CONFIG, ROOT } from '../../server/config.mjs';
import { Devices } from '../../server/devices.mjs';
import { Actions } from '../../server/actions.mjs';
import { Gateway } from '../../server/gateway.mjs';
import { FakeHelper } from '../fake-helper.mjs';
import { FakeMac } from '../fake-mac.mjs';

const MANY = [['codex', 'NT9', { desktop: 4 }], ['codex', 'InkMesh', { desktop: 2 }], ['codex', 'trading-agent-stock-model-benchmark', { desktop: 3, pane: '%128' }], ['codex', 'NeoDisk', { desktop: 6 }], ['codex', 'VisionCraft', { desktop: null }], ['codex', 'Stock Lab'], ['codex', 'ANA OS'], ['codex', 'Kong'], ['pi', 'Review', { desktop: 5 }], ['pi', 'a-very-long-project-name-that-cannot-fit'], ['claude', 'NeoDisk', { desktop: 6 }], ['claude', 'NT9', { pane: '%1' }]];
const VIEWS = [[320, 568], [390, 844], [667, 375], [844, 390]], shots = path.join(ROOT, 'test', 'artifacts');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dirNew = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nt9-'));

for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) test(name, async t => {
  const browser = await type.launch(); t.after(() => browser.close());
  async function rig(st, { clock = true, view = [844, 390], edit, places, legacy=false } = {}) {
    const config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG, 'utf8')); config.hostName = 'Lanny-MacBook-Pro'; config.dictate = { mode: 'startstop', hotkey: 'f5', stopHotkey: 'f6' }; edit?.(config);
    const helper = new FakeHelper(), devices = new Devices(dirNew()), mac = new FakeMac(), actions = new Actions(config, helper, undefined, {}, { mac, verifyMs: 1 }); actions.fresh = cli => ({ cli, folder: 'work', reason: null });
    for (const p of places ?? []) { mac.front = mac.add(...p); await actions.recall.watch(); }
    if(legacy){const state=actions.state.bind(actions);actions.state=async()=>{const x=await state();delete x.inputV1;return x}}
    const gw = await new Gateway({ config, devices, actions, limits: { burst: 1000, perSecond: 1000, lockEveryMs: 0 } }).listen(0);
    helper.on('event', () => gw.refresh());
    const ctx = await browser.newContext({ viewport: { width: view[0], height: view[1] }, hasTouch: true, deviceScaleFactor: 2 }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebSocket/.test(m.text())) errors.push(m.text()); });
    st.after(async () => { await ctx.close(); await gw.close(); });
    if (clock) await page.clock.install({ time: new Date() });
    const url = `http://localhost:${gw.port}/`;
    await page.goto(`${url}#p=${devices.newCode()}`); await page.waitForSelector('#check'); assert.equal(await page.textContent('#check'), gw.waiting.check, 'phone and Mac show the same number');
    assert.equal(new URL(page.url()).hash, '', 'code leaves the address bar'); gw.confirm(true);
    await page.click('[data-lang="zh-CN"]'); // English is the default; this suite reads simplified Chinese
    await page.click('#done'); await page.waitForSelector('#app.live');
    if (clock) await page.clock.pauseAt(new Date(Date.now() + 1500));
    // Pointer events with explicit times, so boundaries are exact and independent of machine load.
    const ev = (sel, kind, at, d = {}) => page.evaluate(([sel, kind, at, d]) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(); const e = new PointerEvent('pointer' + kind, { bubbles: true, cancelable: true, pointerId: d.id??7, pointerType: 'touch', isPrimary: true, button: kind === 'move' ? -1 : 0, clientX: r.x + r.width / 2 + (d.x || 0), clientY: r.y + r.height / 2 + (d.y || 0) }); Object.defineProperty(e, 'timeStamp', { value: at }); el.dispatchEvent(e); }, [sel, kind, at, d]);
    let now = 1000; const key = i => `[data-key="${i}"]`;
    // Yield between simulated seconds so the real loopback server can answer USB heartbeats.
    const tick = async ms => {
      while (ms > 1000) { await page.clock.runFor(1000); await sleep(20); ms -= 1000; }
      await page.clock.runFor(ms);
    };
    const hold = async (sel, ms, end = 'up', d) => { await ev(sel, 'down', now); if (clock) await tick(ms); now += ms; await ev(sel, end, now, d); now += 1000; await sleep(40); };
    const mode = () => page.textContent('#mode'), sent = () => helper.effects().map(e => e.cmd + (e.unit ? '.' + e.unit : '') + (e.n ? '.' + e.n : '') + (e.key ? '.' + e.key : ''));
    return { mac, recall: actions.recall, page, helper, gw, devices, ev, key, hold, mode, sent, errors, url, ctx, tick, at: () => now, skip: ms => { now += ms; } };
  }

  for(const payload of [undefined,185])await t.test('USB loss authenticates saved BLE without chooser or action replay '+(payload||'legacy'),async st=>{
    const {page,gw,sent,errors}=await rig(st,{clock:false});
    const link=new EventEmitter();link.readyState=1;link.blePayload=payload;
    link.close=link.terminate=()=>{if(link.readyState===1){link.readyState=3;link.emit('close')}};
    st.after(()=>link.close());
    link.send=data=>page.evaluate(s=>window.notify(s),data).catch(()=>link.close());
    await page.exposeFunction('bleLine',s=>{
      if(s==='NT9/1')gw.open(link,'nt9:ble:v1');
      else link.emit('message',s,false);
    });
    await page.evaluate(()=>{
      const d=new EventTarget(),tx=new EventTarget();d.id='trusted';
      window.picks=0;window.maxWrite=0;
      Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{picks++;throw Error()}}});
      window.notify=s=>{tx.value=new TextEncoder().encode(s+'\n');tx.dispatchEvent(new Event('characteristicvaluechanged'))};
      let buf='';tx.startNotifications=async()=>{};
      tx.writeValueWithResponse=async b=>{window.maxWrite=Math.max(window.maxWrite,b.length);buf+=new TextDecoder().decode(b);if(buf.endsWith('\n')){const line=buf.trim();buf='';await window.bleLine(line)}};
      d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>tx})}),disconnect(){}};
      btDevice=d;store.set('blePeer',d.id);store.set('preferBLE','0');
    });
    for(const w of gw.wss.clients)w.terminate();
    await page.waitForFunction(()=>live&&medium==='ble',null,{timeout:4000});
    const size=await page.evaluate(()=>window.maxWrite);
    assert.ok(size<=(payload||20));
    assert.equal(size>20,!!payload);
    assert.equal(gw.active.origin,'nt9:ble:v1');
    // The loopback listener is still reachable. A foreign gateway must not
    // take over, then the same gateway should restore USB without a tap.
    const tag=gw.usbTag;
    gw.usbTag='another-gateway';
    await page.waitForTimeout(1850);
    assert.equal(gw.active.origin,'nt9:ble:v1');
    gw.usbTag=tag;
    await page.waitForFunction(()=>live&&medium==='usb',null,{timeout:5000});
    assert.notEqual(gw.active.origin,'nt9:ble:v1');
    assert.equal(await page.evaluate(()=>store.get('preferBLE')),'0');
    assert.equal(await page.evaluate(()=>picks),0);assert.deepEqual(sent(),[]);assert.deepEqual(errors,[]);
  });
  await t.test('USB loss with missing grant offers a tap, never opens picker automatically',async st=>{
    const {page,gw}=await rig(st,{clock:false});
    await page.evaluate(()=>{
      window.picks=0;store.set('blePeer','trusted');
      Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{picks++;throw Error()}}});
    });
    for(const w of gw.wss.clients)w.terminate();
    await page.waitForSelector('[data-path="ble"]',{timeout:1500});
    await page.waitForSelector('#app.live');
    assert.equal(await page.evaluate(()=>picks),0);
  });
  await t.test('cancel automatic BLE handoff stays on USB',async st=>{
    const {page,gw}=await rig(st,{clock:false});
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'bluetooth',{value:{}});
      const d=new EventTarget();d.id='trusted';store.set('blePeer',d.id);btDevice=d;
      d.gatt={connect:()=>new Promise(()=>{}),disconnect(){}};
    });
    for(const w of gw.wss.clients)w.terminate();
    await page.click('#btCancel',{timeout:1800});await page.waitForSelector('#app.live');
    assert.equal(await page.evaluate(()=>medium),'usb');
  });
  await t.test('BLE setup keeps GATT during system prompt, retries and cancels safely',async st=>{
    const {page,gw,errors,sent}=await rig(st);
    let hints=0;gw.on('ble_setup',()=>hints++);
    await page.evaluate(()=>{
      window.selectCount=0;window.disconnects=0;
      const tx=new EventTarget();
      tx.startNotifications=()=>new Promise(()=>{});
      const d=new EventTarget();d.id='test';
      d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>tx})}),disconnect:()=>disconnects++};
      Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{selectCount++;return d}}});
    });
    await page.click('#gear');await page.click('#connections');await page.click('[data-path="ble"]');
    await page.clock.runFor(600);
    assert.match(await page.textContent('#btTitle'),/通知栏/);
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
    assert.equal(await page.evaluate(()=>disconnects),0);
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    await page.clock.runFor(41000);assert.equal(await page.locator('#btRetry').count(),1);
    await page.click('#btRetry');assert.equal(await page.evaluate(()=>selectCount),1);
    await page.click('#btCancel');await page.waitForSelector('#app.live');
    assert.equal(hints,1);assert.deepEqual(sent(),[]);assert.deepEqual(errors,[]);
  });
  if(name==='chromium') await t.test('USB bootstrap caches the keyboard; offline opens without network',async st=>{
    const {page,ctx}=await rig(st,{clock:false});
    await page.waitForFunction(()=>offlineUI && !!navigator.serviceWorker.controller);
    await page.click('#gear');await page.click('#connections');
    assert.equal(await page.locator('[data-path]').count(),3);
    await ctx.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#gear');
    assert.equal(await page.locator('.key').count(),5);
    assert.equal(await page.locator('#app.live').count(),0);
    await page.click('#gear');await page.click('#connections');
    assert.equal(await page.locator('[data-path="ble"]').count(),1);
  });

  await t.test('Settings tiles, navigation and bindings stay inside the screen', async st => {
    const r=await rig(st,{clock:false,places:MANY}), p=r.page;
    p.setDefaultTimeout(3500);
    await p.click('#gear');
    assert.equal(await p.locator('.tiles button').count(),6);
    const check=async()=>assert.equal(await p.evaluate(()=>{
      const s=document.querySelector('#sheet'),k=document.querySelector('#keys');
      return s.scrollHeight<=s.clientHeight+1 && s.scrollWidth<=s.clientWidth+1 && s.getBoundingClientRect().right<=k.getBoundingClientRect().left+1;
    }),true);
    await check();
    await p.click('#bindings');await p.click('#bindBrowser');await p.click('#bind_chrome');
    await p.waitForSelector('#bindBrowser');assert.match(await p.textContent('#bindBrowser'),/Chrome/);
    await p.click('#editPhrases');assert.equal(await p.locator('.matrix button').count(),6);
    assert.match(await p.textContent('#phrase6'),/继续/);
    for(const width of [800,640]){
      await p.setViewportSize({width,height:width/2});
      for(const cat of ['sound','link','cursor','keys','general']){
        await p.click('#tab_'+cat);await check();
      }
      await p.click('[data-lang="en"]');await check();
    }
    await p.click('#prefBack');await p.click('#advancedPrefs');await p.waitForSelector('#manage');
    await p.click(r.key(2));assert(await p.isHidden('#sheet'));
  });

  await t.test('no clipping or scrolling in any view, theme, language or panel', async st => {
    const { page, errors, key, hold, recall } = await rig(st, { clock: false, places: MANY }); recall.places.find(p => p.project === 'InkMesh').lost = 'place_moved'; recall.unsure = true; recall.changed();
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of VIEWS) {
      await page.setViewportSize({ width: w, height: h });
      for (const theme of ['mono', 'cool', 'warm']) for (const lang of ['zh-CN', 'en']) {
        await page.evaluate(([a, b]) => { theme = a; lang = b; render(); }, [theme, lang]);
        for (const m of ['agent', 'all', 'magic', 'ws', 'del', 'pad', 'dict']) {
          const bad = await page.evaluate(m => { dictNote = t('dict.started'); mode = m === 'all' ? 'agent' : m; allOf = m === 'all' ? 'codex' : null; render(); const out = [], W = innerWidth, H = innerHeight;
            if (document.scrollingElement.scrollHeight > H || document.scrollingElement.scrollWidth > W) out.push('page scrolls');
            for (const el of document.querySelectorAll('button,#pad,.center,#bar')) { const r = el.getBoundingClientRect(); if (!r.width) continue; const n = (el.dataset.act || el.dataset.key || el.id || el.className) + (el.dataset.slot || ''); if (r.left < 0 || r.top < 0 || r.right > W + .5 || r.bottom > H + .5) out.push(n + ' outside'); if (el.tagName === 'BUTTON' && (r.width < 44 || r.height < 44)) out.push(n + ` ${r.width}x${r.height}`); if (el.scrollHeight > el.clientHeight + 1) out.push(n + ' content too tall'); }
            for (const el of document.querySelectorAll('.key span,.cell span,.act,#mode')) if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' || el.offsetWidth > el.parentElement.clientWidth) out.push('text cut: ' + el.textContent);
            return out; }, m);
          assert.deepEqual(bad, [], `${w}x${h} ${theme} ${lang} ${m}`);
        }
        if (name === 'chromium' && theme === 'cool') for (const all of [null, 'codex']) { await page.evaluate(a => { mode = 'agent'; allOf = a; render(); }, all); await page.screenshot({ path: path.join(shots, `r4-${all ? 'all' : 'agent'}-${w}x${h}-${lang.slice(0, 2)}.png`) }); }
        await page.evaluate(() => { allOf = null; mode = 'magic'; render(); });
        if (name === 'chromium' && (lang === 'zh-CN' || theme === 'cool')) await page.screenshot({ path: path.join(shots, `${w}x${h}-${theme}-${lang.slice(0, 2)}.png`) });
      }
    }
    for (const [w, h] of VIEWS) { await page.setViewportSize({ width: w, height: h }); await page.click('#gear'); const over = await page.evaluate(() => { const s = document.querySelector('#sheet'); return [s.scrollWidth > s.clientWidth, s.scrollHeight > s.clientHeight]; }); assert.deepEqual(over, [false, false], `settings ${w}x${h}`); await page.click('#close'); }
    assert.deepEqual(errors, []);
  });

  await t.test('connection and settings stay inside the display in every mode', async st => {
    const {page,errors}=await rig(st,{clock:false,places:MANY});
    for(const [width,height] of [...VIEWS,[720,264],[393,851]]){
      await page.setViewportSize({width,height});
      const failures=await page.evaluate(()=>{
        const failures=[],portrait=innerHeight>=innerWidth;
        let baseline;
        for(const m of ['agent','magic','ws','del','pad','dict']){
          mode=m;render();
          const rect=s=>document.querySelector(s).getBoundingClientRect();
          const display=rect('#panel'), rail=rect('#keys');
          for(const s of ['#bar','#link','#gear']){
            const box=rect(s);
            if(!box.width || (portrait ? box.bottom>display.bottom+.5 || box.bottom>=rail.top : box.right>display.right+.5 || box.right>=rail.left)) failures.push(m+s);
          }
          const geometry=JSON.stringify([...document.querySelectorAll('.key,#gear,#link')].map(el=>el.getBoundingClientRect()));
          baseline??=geometry;
          if(geometry!==baseline) failures.push(m+' moved');
        }
        return failures;
      });
      assert.deepEqual(failures,[],width+'x'+height);
    }
    assert.deepEqual(errors,[]);
  });

  await t.test('landscape keyboard stays on the right, including portrait viewports', async st => {
    const r = await rig(st);
    for (const [width, height] of [...VIEWS, [720, 264], [360, 686]]) {
      await r.page.setViewportSize({ width, height });
      const layout = await r.page.evaluate(() => {
        const panel = document.querySelector('#panel'), keys = [...document.querySelectorAll('.key')];
        const panelRect = panel.getBoundingClientRect(), portrait = innerHeight >= innerWidth;
        return {
          count: keys.length,
          right: keys.every((el, i) => {
            const b = el.getBoundingClientRect(), prev = keys[i - 1]?.getBoundingClientRect();
            return b.width >= 44 && b.height >= 44 && b.x >= 0 && b.y >= 0 &&
              b.bottom <= innerHeight + .5 && b.right <= innerWidth + .5 &&
              (portrait ? b.top > panelRect.bottom && (!prev || prev.left > b.right)
                        : b.left > panelRect.right && (!prev || prev.bottom < b.top));
          }),
          wide: panel.clientWidth > panel.clientHeight
        };
      });
      assert.deepEqual(layout, {count:5, right:true, wide:true}, width+'x'+height);
    }
    await r.page.tap(r.key(2));
    assert.equal(await r.mode(), '魔法键 1/2');
    await r.hold(r.key(3), 510);
    await r.ev('#pad','down',r.at());
    await r.ev('#pad','move',r.at()+20,{x:-12,y:24});
    await r.tick(50); await sleep(70);
    await r.ev('#pad','up',r.at()+90,{x:-12,y:24});
    const m = r.helper.effects().find(e=>e.cmd==='move');
    assert(m && m.dx > m.dy && m.dy > 0, JSON.stringify(m));
    assert.deepEqual(r.errors, []);
  });

  await t.test('Input: five side keys preserve fullscreen and recover only by preference',async st=>{
    const r=await rig(st,{clock:false}),p=r.page;
    await p.evaluate(()=>{
      let full=null;
      window.fsCalls=[];
      Object.defineProperty(document,'fullscreenElement',{get:()=>full});
      document.documentElement.requestFullscreen=async()=>{
        fsCalls.push('enter');full=document.documentElement;document.dispatchEvent(new Event('fullscreenchange'))
      };
      document.exitFullscreen=async()=>{
        fsCalls.push('exit');full=null;document.dispatchEvent(new Event('fullscreenchange'))
      };
    });
    const tap=i=>p.tap(r.key(i));
    await tap(1);assert.deepEqual(await p.evaluate(()=>fsCalls),[]);
    await p.evaluate(()=>toggleFull());
    for(const i of [0,1,2,3,0,4])await tap(i);
    assert.deepEqual(await p.evaluate(()=>fsCalls),['enter']);
    await p.evaluate(()=>document.exitFullscreen());
    await tap(2);
    assert.equal(await p.evaluate(()=>mode),'magic');
    assert.deepEqual(await p.evaluate(()=>fsCalls),['enter','exit','enter']);
    await p.evaluate(()=>toggleFull());await tap(0);
    assert.deepEqual(await p.evaluate(()=>fsCalls),['enter','exit','enter','exit']);
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Input: mouse modes, independent hold across lifts, Esc and keyboard',async st=>{
    const r=await rig(st),p=r.page,k=r.key(3),at=r.at();
    assert.deepEqual(await p.evaluate(()=>Array.from("abcdefghijklmnopqrstuvwxyz",k=>vkMap.get(k))),[0,11,8,2,14,3,5,4,34,38,40,37,46,45,31,35,12,15,1,17,32,9,13,7,16,6]);
    await r.ev(k,'down',at);await r.ev(k,'up',at+40);
    assert.equal(await p.evaluate(()=>mode),'mouse');
    assert.equal(await p.textContent('#mode'),await p.evaluate(()=>'⇄ '+t('input.keyboard')));
    await r.ev(k,'down',at+180);await r.ev(k,'up',at+230);
    assert.equal(await p.evaluate(()=>mode),'keyboard');
    assert.equal(await p.textContent('#mode'),await p.evaluate(()=>'⇄ '+t('mode.pad')));assert.deepEqual(r.sent(),[]);
    await r.hold('[data-vk="⌃"]',40);await r.hold('[data-vk="c"]',40);await r.hold('[data-vk="j"]',40);
    assert.deepEqual(r.helper.effects().slice(-2),[{cmd:'inputKey',code:8,mods:4},{cmd:'inputKey',code:38,mods:0}]);
    await r.hold(k,40);await r.hold(r.key(1),40);await r.hold(r.key(2),40);
    assert.deepEqual(r.sent().slice(-2),['middle','rightClick']);
    await r.ev(k,'down',r.at());
    for(const x of [20,30]){
      await r.ev('#pad','down',r.at()+100,{id:9});
      await r.ev('#pad','move',r.at()+120,{id:9,x});
      await r.ev('#pad','up',r.at()+140,{id:9,x});
    }
    await r.ev(k,'up',r.at()+400);await sleep(140);
    assert.deepEqual(r.sent().slice(-4),['dragStart','move','move','dragEnd']);
    await r.ev(k,'down',r.at()+600);await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await sleep(120);
    assert.deepEqual(r.sent().slice(-2),['dragStart','dragEnd']);
    await r.hold(r.key(0),650);assert.equal(await p.evaluate(()=>mode),'mouse');
    assert.equal(r.helper.effects().at(-1).code,53);
    await r.hold(r.key(0),60);assert.equal(await p.evaluate(()=>mode),'agent');
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Input: Magic swipe suppresses tap, persists bindings and restores page',async st=>{
    const r=await rig(st,{clock:false}),p=r.page;
    r.gw.actions.prefs.file=path.join(dirNew(),'tiles.json');
    await r.hold(r.key(2),40);
    const slide=async(sel,x)=>{await r.ev(sel,'down',r.at());await r.ev(sel,'move',r.at()+100,{x});await r.ev(sel,'up',r.at()+170,{x});r.skip(1000)};
    await slide('[data-slot="6"]',-100);
    assert.equal(await p.locator('.customTile.empty').count(),9);
    await r.hold('.customTile',50);assert.deepEqual(r.sent(),[]);
    await p.click('#gear');await p.click('#bindings');await p.click('#customTiles');
    for(const choice of ['1','shortcuts','copy'])await p.click('[data-opt="'+choice+'"]');
    await p.waitForSelector('[data-opt="1"]');await p.click('#close');
    assert.equal(await p.locator('.customTile.empty').count(),8);
    await r.hold('[data-slot="1"]',60);assert.deepEqual(r.sent(),['tileKey.cmd+c']);
    await r.hold(r.key(3),60);await r.hold(r.key(0),50);
    assert.equal(await p.locator('.customTile').count(),9);
    await slide('[data-slot="1"]',140);assert.equal(await p.locator('.magicC1').count(),1);
    assert.deepEqual(r.sent(),['tileKey.cmd+c']);assert.deepEqual(r.errors,[]);
  });
  await t.test('Magic submit gesture and independent mic and connection indicators',async st=>{
    const r=await rig(st),p=r.page,cont='[data-slot="6"]';
    await r.hold(r.key(2),50);
    await r.hold(cont,499);
    await r.hold(cont,500);
    await r.hold(cont,700,'up',{x:400});
    await r.hold(r.key(2),50);
    assert.deepEqual(r.sent(),['phrase','phrase','enter']);
    assert.equal(r.helper.effects()[0].submit,undefined);
    assert.equal(r.helper.effects()[1].submit,true);
    await p.evaluate(()=>{onDictate({detail:{sent:'toggle'}});toast('↵')});
    assert(await p.isVisible('#link'));assert(await p.isVisible('#voiceSign'));
    await r.tick(1700);assert(!await p.isVisible('#voiceSign'));
    await p.click('#link');assert(await p.isVisible('#sheet'));
    assert.deepEqual(r.errors,[]);
  });
  await t.test('C1: third key never locks, CONT bottom right, ACK center left, no replay',async st=>{
    const r=await rig(st),p=r.page;
    for(const ms of [50,1000,4000])await r.hold(r.key(2),ms);
    assert.deepEqual(r.sent(),[]);
    assert.deepEqual(await p.locator('.key').allTextContents(),['智能体','工作区','魔法键','输入','听写']);
    assert.deepEqual(await p.locator('.magicC1 .cell').allTextContents(),['浏览器','编辑器','修测','进度','收到','同意','复查','继续']);
    await p.evaluate(()=>{lang='en';render()});
    assert.deepEqual(await p.locator('.key').allTextContents(),['Agent','Workspace','Magic Key','Input','Dictate']);
    assert.deepEqual(await p.locator('.phrases button').allTextContents(),['Fix & test','Progress','ACK','Agree','Review','CONT']);
    await r.hold('[data-slot="6"]',50,'up',{x:400});assert.deepEqual(r.sent(),[]);
    await r.hold('[data-slot="6"]',50);await r.hold('[data-slot="6"]',50);await sleep(90);
    assert.deepEqual(r.sent(),['phrase']);assert.equal(r.helper.effects()[0].text,'continue');assert.deepEqual(r.errors,[]);
  });
  await t.test('Workspace: click only shows the panel, 250 ms double click goes back, 251 ms does not', async st => {
    const r = await rig(st), tap = async gap => { await r.ev(r.key(1), 'down', r.at()); await r.ev(r.key(1), 'up', r.at() + 40); await r.ev(r.key(1), 'down', r.at() + 40 + gap); await r.ev(r.key(1), 'up', r.at() + 80 + gap); r.skip(2000); await sleep(60); };
    await r.hold(r.key(1), 40); assert.equal(await r.mode(), '工作区'); assert.deepEqual(r.sent(), []); r.skip(1000);
    await tap(251); assert.deepEqual(r.sent(), []); await tap(250); assert.deepEqual(r.sent(), ['back']);
    await r.ev(r.key(1), 'down', r.at()); await r.ev(r.key(1), 'up', r.at() + 20); await r.ev('[data-slot="2"]', 'down', r.at() + 40); await r.ev('[data-slot="2"]', 'up', r.at() + 60); await r.ev(r.key(1), 'down', r.at() + 90); await r.ev(r.key(1), 'up', r.at() + 110); await sleep(60);
    assert.deepEqual(r.sent(), ['back', 'goto.2'], 'choosing a desktop cancels the pending double click');
    await sleep(150); assert(await r.page.$('.cell.cur[data-slot="2"]')); await r.hold('[data-slot="8"]', 40); assert.equal(r.sent().length, 2, 'unavailable desktop sends nothing'); assert.match(await r.page.textContent('#toast'), /没有这个桌面/);
  });
  await t.test('Workspace: unknown current desktop is not drawn; without shortcuts it falls back to left and right', async st => {
    const r = await rig(st); r.helper.current = null; r.gw.refresh(); await sleep(150); await r.hold(r.key(1), 40); assert.equal(await r.page.$('.cell.cur'), null);
    r.helper.direct = Array(9).fill(false); r.gw.refresh(); await sleep(150); assert.equal((await r.page.$$('.cell')).length, 2); await r.hold('[data-act="ws.left"]', 40); assert.deepEqual(r.sent(), ['step']);
  });
  await t.test('Remote cursor: default arrow, ring, off, persistent across reload',async st=>{
    const r=await rig(st,{clock:false});
    for(const style of ['arrow','ring','off']){
      await r.page.evaluate(()=>setMode('pad'));
      await r.hold('#pad',40);await sleep(100);
      const cmd=r.helper.effects().at(-1);assert.equal(cmd.cmd,'tap');assert.equal(cmd.cursor,style);
      if(style==='off')break;
      await r.page.click('#gear');await r.page.click('#cursorStyle');await r.page.click('#close');
      await r.page.reload();await r.page.waitForSelector('#app.live');
    }
    assert.equal(r.helper.effects().filter(e=>e.cmd==='cursorHide').length,2);
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Legacy host / Keypad B: slide locks out deletion, slow/fast/vertical, scroll and toolbar',async st=>{
    const r=await rig(st,{legacy:true});
    for(const [x,y,dt] of [[30,0,180],[-42,0,30],[0,18,120]]){
      let a=r.at();await r.ev(r.key(3),'down',a);await r.ev(r.key(3),'move',a+dt,{x,y});await r.tick(600);await r.ev(r.key(3),'up',a+610,{x,y});r.skip(1000)
    }
    await sleep(100);assert.deepEqual(r.helper.effects().map(m=>m.dir),['right','prevWord','down']);
    assert.equal(await r.mode(),'智能体');
    await r.hold(r.key(3),510);let a=r.at();
    await r.ev('#pad','down',a);await r.ev('#pad','down',a+1,{id:8,x:15});
    await r.ev('#pad','move',a+18,{y:34});await r.tick(30);
    await r.ev('#pad','up',a+45,{y:34});await r.ev('#pad','up',a+46,{id:8,x:15});
    await r.hold('#pad',30);await sleep(80);assert.equal(r.sent().at(-1),'scroll');assert(!r.sent().includes('tap'));
    assert.deepEqual(await r.page.locator('.acts button').allTextContents(),['撤销','右键','粘贴','复制']);
    assert(await r.page.evaluate(()=>document.querySelector('#keys').getBoundingClientRect().left>document.querySelector('#panel').getBoundingClientRect().right));
    for(const verb of ['undo','rightClick','paste','copy']){
      await r.hold('[data-act="pad.'+verb+'"]',50);assert.equal(r.sent().at(-1),verb)
    }
    await r.hold(r.key(3),80);assert.equal(await r.mode(),'触控板');await r.hold('[data-act="del.word"]',30);
    assert.equal(r.sent().at(-1),'del.word');await r.tick(10100);assert.equal(await r.page.locator('#pad').count(),1);
    assert.equal(await r.page.locator('[data-act="del.word"]').count(),0);await r.hold(r.key(3),550);assert.equal(await r.mode(),'智能体');assert.deepEqual(r.errors,[])
  });
  await t.test('Legacy host / App decks: release, hold, cancel, drag out, quick delete and exit',async st=>{
    const r=await rig(st,{legacy:true}),p=r.page;
    const effects=()=>r.helper.effects().filter(e=>e.cmd==='deck').map(e=>e.op);
    const btn=i=>'.deck button:nth-child('+i+')';
    await r.hold(r.key(2),40);await r.hold('[data-slot="1"]',40);
    assert.deepEqual(await p.locator('.deck .act').allTextContents(),['←','→','↻','地址栏','＋','×']);
    await r.hold(btn(6),520,'cancel');await r.hold(btn(6),50,'up',{x:400});assert.deepEqual(effects(),[]);
    for(let i=1;i<=6;i++){await r.hold(btn(i),60);await r.hold(btn(i),510)}
    assert.deepEqual(effects(),['back','prevTab','forward','nextTab','reload','hardReload','address','copyURL','newTab','newWindow','closeTab','restoreTab']);
    await r.hold(r.key(3),30);await r.tick(10100);assert.equal(await p.locator('.deck .act').count(),6);
    await r.hold(r.key(2),50);await r.hold('[data-slot="4"]',40);
    assert.deepEqual(await p.locator('.deck .act').allTextContents(),['撤销','全选','复制','粘贴','换行','保存']);
    for(let i=1;i<=6;i++)await r.hold(btn(i),50);
    assert.deepEqual(effects().slice(-6),['undo','selectAll','copy','paste','newline','save']);
    await p.evaluate(()=>{lang='en';render()});
    assert.deepEqual(await p.locator('.deck .act').allTextContents(),['Undo','All','Copy','Paste','Enter','Save']);
    await r.hold(r.key(3),550);assert.equal(await r.mode(),'Magic Key');
    await r.hold(r.key(3),550);assert.equal(await p.locator('.acts .act').count(),4);assert.deepEqual(r.errors,[]);
  });
  await t.test('Legacy host / Keypad B: only confirmed Browser and Editor enter Mouse',async st=>{
    const r=await rig(st,{legacy:true});
    for(const i of [1,4,10,11]){
      await r.hold(r.key(2),40);await r.hold('[data-slot="'+i+'"]',40);await sleep(90);
      assert.equal(await r.mode(),i===1?'浏览器':i===4?'编辑器':'魔法键')
    }
    await r.tick(900);r.helper.reply.app={status:'rejected',reason:'not_installed'};await r.hold('[data-slot="1"]',30);
    assert.equal(await r.mode(),'魔法键');assert.deepEqual(r.errors,[])
  });
  await t.test('Legacy host / Backspace: 499 ms deletes one character, 500 ms opens the trackpad without deleting', async st => {
    const r = await rig(st,{legacy:true});
    await r.hold(r.key(3), 499); assert.deepEqual(r.sent(), ['del.char']); assert.equal(await r.mode(), '快速删除');
    await r.tick(9500); await r.hold('[data-act="del.word"]', 40); await r.tick(9900); assert.equal(await r.mode(), '快速删除', 'use extends the panel'); await r.tick(200); assert.equal(await r.mode(), '智能体');
    await r.hold(r.key(3), 500); assert.deepEqual(r.sent(), ['del.char', 'del.word']); assert.equal(await r.mode(), '触控板');
    await r.hold(r.key(3), 5000); assert.equal(await r.mode(),'智能体');await r.hold(r.key(3),510); assert.equal(r.sent().length, 2, 'no repeat while held');
    await r.ev('#pad', 'down', r.at()); await r.ev('#pad', 'up', r.at() + 80); await r.ev('#pad', 'down', r.at() + 500); await r.ev('#pad', 'move', r.at() + 520, { x: 30 }); await r.tick(40); await r.ev('#pad', 'up', r.at() + 560, { x: 30 }); r.skip(1000); await sleep(60);
    assert.deepEqual(r.sent().slice(2), ['tap', 'move']); await r.hold('[data-act="pad.copy"]', 30); assert.equal(r.sent().at(-1), 'copy'); await r.hold(r.key(3), 510); assert.equal(await r.mode(), '智能体');
  });
  await t.test('Legacy host / Trackpad: one-finger hold down, drag, release and cancellation',async st=>{
    const r=await rig(st,{legacy:true});await r.hold(r.key(3),500);
    for(const end of ['up','cancel']){
      const a=r.at(),start=r.sent().length;
      await r.ev('#pad','down',a);await r.tick(349);assert.equal(r.sent().length,start);
      await r.tick(2);await sleep(70);assert.equal(r.sent().at(-1),'dragStart');
      await r.ev('#pad','move',a+410,{x:15});await r.tick(30);
      await r.ev('#pad',end,a+450,{x:15});await sleep(90);r.skip(1000);
      assert.deepEqual(r.sent().slice(start),['dragStart','move','dragEnd']);
    }
    await r.hold('#pad',1700);await sleep(100);
    assert.deepEqual(r.sent().slice(-4),['dragStart','move','move','dragEnd']);
    await r.tick(2000);assert.equal(r.sent().at(-1),'dragEnd');
    await r.hold(r.key(3),510);assert.equal(await r.mode(),'智能体');
  });
  await t.test('Legacy host / Trackpad: double click, second-touch drag, two-finger right click and precision',async st=>{
    const r=await rig(st,{legacy:true});await r.hold(r.key(3),510);
    const a=r.at(),ev=(kind,dt,d)=>r.ev('#pad',kind,a+dt,d);
    for(const at of [0,145,800]){await ev('down',at);await ev('up',at+60)}
    await ev('down',950);await ev('move',980,{x:12});await ev('up',1050,{x:12});
    await ev('down',1400);await ev('down',1410,{id:8,x:40});
    await ev('up',1460);await ev('up',1480,{id:8,x:40});
    await ev('down',1800);await ev('move',1900,{x:5});await ev('up',1910,{x:5});
    await sleep(180);assert.deepEqual(r.sent(),['tap','tap','tap','dragStart','move','dragEnd','rightClick','move']);
    assert(r.helper.effects().at(-1).dx<10);
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Legacy host / Trackpad: two-finger inertia and stop without a click',async st=>{
    const r=await rig(st,{legacy:true});await r.hold(r.key(3),510);const a=r.at();
    await r.ev('#pad','down',a);await r.ev('#pad','down',a+5,{id:8,x:45});
    await r.ev('#pad','move',a+20,{y:36});await r.tick(30);
    await r.ev('#pad','up',a+35,{y:36});await r.ev('#pad','up',a+42,{id:8,x:45});
    await r.tick(100);await sleep(120);assert(r.sent().length>1);assert(r.sent().every(x=>x==='scroll'));
    await r.hold('#pad',40);const n=r.sent().length;await r.tick(300);await sleep(80);
    assert.equal(r.sent().length,n);assert.equal(r.sent().at(-1),'scroll');
  });
  await t.test('Legacy host / Trackpad: quick delete keeps the pad and restores all four keys after 10s',async st=>{
    const r=await rig(st,{legacy:true});await r.hold(r.key(3),510);await r.hold(r.key(3),60);
    assert.deepEqual(await r.page.evaluate(()=>{const el=document.querySelector('#timer');return [el.style.animationDuration,getComputedStyle(el).opacity]}),['10000ms','0.19']);
    await r.tick(2000);await r.hold('[data-act="del.word"]',50);
    await r.tick(2000);await r.hold('[data-act="del.line"]',50);
    assert.deepEqual(r.sent(),['del.char','del.word','del.line']);
    await r.tick(9900);assert.equal(await r.page.locator('[data-act="del.word"]').count(),1);
    await r.tick(120);assert.equal(await r.mode(),'触控板');
    assert.deepEqual(await r.page.locator('.acts button').allTextContents(),['撤销','右键','粘贴','复制']);
  });
  await t.test('Legacy host / Quick delete: editor-specific capabilities and late taps stay inside 10s',async st=>{
    const r=await rig(st,{legacy:true});
    r.helper.reply.del={status:'dispatched',detail:{units:['word','line']}};
    await r.hold(r.key(3),40);for(let n=0;n<40&&await r.page.locator('.grid .off').count()!==2;n++)await sleep(30);
    assert.equal(await r.page.locator('.grid .off').count(),2);
    await r.tick(9900);await r.hold('[data-act="del.line"]',320);
    await r.tick(9500);await r.hold('[data-act="del.word"]',40);
    await r.hold('[data-act="del.all"]',40);await r.hold('[data-act="del.sentence"]',40);
    assert.deepEqual(r.sent(),['del.char','del.line','del.word']);
    await r.tick(9900);assert.equal(await r.mode(),'快速删除');await r.tick(200);assert.equal(await r.mode(),'智能体');
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Doubao: short tap toggles once, hold and blur release right Command, voice pad stays available',async st=>{
    const r=await rig(st,{edit:c=>{c.dictate={mode:'dual',hotkey:'rightalt+space',holdHotkey:'rightcmd'}}});
    const k=r.key(4),log=()=>r.helper.effects().map(e=>[e.key,e.phase??'tap']);
    await r.hold(k,120,'cancel');assert.deepEqual(log(),[]);
    await r.hold(k,120);await r.hold(k,499);await sleep(80);
    assert.deepEqual(log(),[['rightalt+space','tap'],['rightalt+space','tap']]);
    await r.hold(r.key(3),510);await r.hold(k,800);await sleep(90);
    assert.deepEqual(log().slice(2),[['rightcmd','down'],['rightcmd','up']]);
    assert.equal(await r.mode(),'听写');
    await r.ev(k,'down',r.at());await r.tick(510);await sleep(70);
    await r.page.evaluate(()=>dispatchEvent(new Event('blur')));await sleep(110);
    assert.deepEqual(log().slice(4),[['rightcmd','down'],['rightcmd','up']]);
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Voice pad: corner taps, crossing, red ring, drag cancel and mode exit',async st=>{
    const r=await rig(st,{edit:c=>{c.dictate={mode:'dual',hotkey:'rightalt+space',holdHotkey:'rightctrl'}}});
    await r.hold(r.key(4),60);await r.tick(2000);
    assert(await r.page.isVisible('#touchRing'));
    assert.equal(r.sent()[0],'hotkey.rightalt+space');
    for(const k of ['Undo','Tidy','Delete','Line'])await r.hold('#v'+k,60);
    assert.deepEqual(r.sent().slice(1),['undo','tidy','del.char','lineBreak']);
    const a=r.at();
    await r.ev('#vDelete','down',a);await r.ev('#pad','move',a+80);await r.ev('#pad','up',a+150);
    await sleep(80);assert.equal(r.sent().at(-1),'move');assert.equal(r.helper.effects().at(-1).cursor,'ring');
    assert.equal(r.sent().filter(x=>x==='del.char').length,1);
    await r.ev('#pad','down',a+600);await r.tick(460);await r.ev('#pad','cancel',a+1100);
    await sleep(90);assert.deepEqual(r.sent().slice(-2),['dragStart','dragEnd']);
    await r.hold(r.key(1),50);assert(!await r.page.isVisible('#touchRing'));assert.deepEqual(r.errors,[]);
  });
  await t.test('Dictate: starts on press; 500 ms latches, 501 ms stops; cancel and blur end a hold', async st => {
    const r = await rig(st);
    await r.ev(r.key(4), 'down', r.at()); await sleep(60); assert.deepEqual(r.sent(), ['hotkey.f5']); await r.ev(r.key(4), 'up', r.at() + 500); r.skip(1500); await sleep(60); assert.equal(r.sent().length, 1);
    assert(await r.page.isVisible('#touchRing')); assert(!/录音中/.test(await r.page.textContent('#panel')));
    await r.hold(r.key(4), 80); assert.deepEqual(r.sent(), ['hotkey.f5', 'hotkey.f6']);
    await r.hold(r.key(4), 501); assert.equal(r.sent().length, 4); await r.hold(r.key(4), 100, 'cancel'); assert.equal(r.sent().length, 6);
    await r.ev(r.key(4), 'down', r.at()); await sleep(50); await r.page.evaluate(() => dispatchEvent(new Event('blur'))); await sleep(60); assert.equal(r.sent().length, 8); await r.ev(r.key(4), 'up', r.at() + 900); await sleep(60); assert.equal(r.sent().length, 8);
  });
  await t.test('sliding off, a second finger, rotation and unset slots send nothing', async st => {
    const r = await rig(st, { edit: c => { c.agentView = 'slots'; } });
    await r.hold('[data-slot="1"]', 50, 'up', { x: 400 }); await r.hold('[data-slot="5"]', 50); assert.deepEqual(r.sent(), []);
    await r.ev(r.key(2), 'down', r.at()); await r.page.setViewportSize({ width: 390, height: 844 }); await sleep(80); await r.tick(3000); await sleep(50); assert.deepEqual(r.sent(), [], 'rotation cancels a hold');
    assert.equal(await r.page.$('.key.down'), null);
  });
  await t.test('offline disables sending; reconnect restores the panel and replays nothing', async st => {
    const r = await rig(st, { clock: false }); await r.hold(r.key(2), 50);
    for (const ws of r.gw.wss.clients) ws.terminate(); await r.page.waitForFunction(() => !document.querySelector('#app').classList.contains('live'));
    await r.hold('[data-slot="1"]', 30); await r.hold(r.key(3), 30); assert.deepEqual(r.sent(), []); assert.match(await r.page.textContent('#toast'), /未发送/);
    await r.page.waitForSelector('#app.live'); await sleep(200); assert.deepEqual(r.sent(), []); assert.equal(await r.mode(), '魔法键 1/2');
    await r.page.reload(); await r.page.waitForSelector('#app.live'); assert.equal(await r.mode(), '魔法键 1/2', 'return visit opens the last panel without pairing'); await r.hold('[data-slot="1"]', 30); assert.deepEqual(r.sent(), ['app']);
    await r.page.waitForSelector('#toast:not([hidden])'); assert.match(await r.page.textContent('#toast'), /Mac 已确认/);
    r.gw.revoke('all'); await r.page.waitForSelector('#code'); await r.page.reload(); await r.page.waitForSelector('#code'); assert.deepEqual(r.errors, []);
  });
  const top = c => `[data-act="recall.next"][data-cli="${c}"]`, text = (r, s) => r.page.textContent(s), CODEX = ['D', 'C', 'B', 'A'].map(n => ['codex', n]);
  await t.test('Strict A2: pinned order, tail only, sparse and overflow columns',async st=>{
    const r=await rig(st),p=r.page;
    const send=r.gw.send.bind(r.gw);
    r.gw.send=(c,m)=>['state','recall'].includes(m.type)?undefined:send(c,m);
    await sleep(180);
    const names=()=>p.$$eval('.agents .top',es=>es.map(e=>e.dataset.cli));
    const fixed=['claude','codex','pi'];
    assert.deepEqual(await names(),[...fixed,'dsh-tui']);
    const populate=n=>p.evaluate(n=>{
      const x=S.recall.clis.find(x=>x.cli==='codex');
      x.places=Array.from({length:n},(_,i)=>({id:'demo'+i,name:'Project '+i,cli:x.cli,live:true,desktop:2}));
      x.queue=x.places.map(p=>p.id);render();
      return [...document.querySelectorAll('.agents>*')].map(e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]);
    },n);
    const geometry=await populate(0);
    assert.equal(geometry.length,16);
    for(const n of [1,2,3,4,5,7,16,17,32,33]){
      assert.deepEqual(await populate(n),geometry);
      assert.equal(await p.locator('.agents [data-act="recall.go"]').count(),Math.min(n-1,2));
      assert.equal(await p.locator('.agents .gui').count(),4);
    }
    await r.hold(top('codex'),520);
    assert.equal(await p.locator('.directory button').count(),16);
    await r.hold('[data-act=page]',40);
    assert.match(await p.locator('.directory button').first().textContent(),/^17/);
    await r.hold('[data-act=locate]',40);await p.fill('#seat','33');await p.click('#goSeat');
    assert.match(await p.textContent('#sheet'),/Project 32/);await p.click('#noSeat');
    await p.click('#more');
    await p.click('#gear');await p.click('#laneConfig');
    await p.click('[data-pin="codex"]');await p.click('[data-pin="dsh-tui"]');await p.click('#savePins');
    assert.deepEqual(await names(),['codex','dsh-tui','pi','claude']);
    await p.click('#gear');await p.click('#laneConfig');await p.click('#defaults');await p.click('#savePins');
    assert.deepEqual(await names(),[...fixed,'dsh-tui']);
    await p.evaluate(()=>{
      for(const cli of ['gemini','qwen']){
        const place={id:cli+'1',name:'Demo',cli,live:true,desktop:5};
        S.recall.clis.push({cli,queue:[place.id],places:[place]});
      }render();
    });
    const before=await p.evaluate(()=>seq);
    await p.click('[data-tail="qwen"]');await r.hold(top('qwen'),40);
    assert.equal(await p.evaluate(()=>seq),before);
    await r.tick(300);await r.hold(top('qwen'),520);
    assert.equal(await p.evaluate(()=>allOf),'qwen');
    await r.hold(r.key(1),50);await r.hold(r.key(0),50);
    assert.deepEqual(await names(),[...fixed,'qwen']);
    for(const [width,height] of [...VIEWS,[875,420],[720,264]]){
      await p.setViewportSize({width,height});
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.agents button,[data-tail],#more,#gear,.key')].filter(el=>{
        const b=el.getBoundingClientRect();return b.width<43.99||b.height<43.99||b.left<-.1||b.top<-.1||b.right>innerWidth+.1||b.bottom>innerHeight+.1||el.scrollHeight>el.clientHeight+1
      }).map(el=>el.textContent)),[],width+'x'+height);
    }
    await p.evaluate(()=>{S.recall.clis=S.recall.clis.slice(0,3);render()});
    assert.deepEqual(await names(),[...fixed,'dsh-tui']);
    assert.deepEqual(r.mac.log,[]);assert.deepEqual(r.errors,[]);
  });
  await t.test('Seven presses walk the complete queue, only preview changes',async st=>{
    const r=await rig(st,{places:['G','F','E','D','C','B','A'].map(n=>['codex',n])});
    const history=()=>r.page.$$eval('.agents [data-act="recall.go"] strong',es=>es.map(e=>e.textContent));
    const fixed=await history();assert.deepEqual(fixed,['C','D']);
    for(const next of ['C','D','E','F','G','A','B','C']){
      await r.hold(top('codex'),40);await sleep(110);
      assert.match(await text(r,top('codex')),new RegExp('→ '+next));assert.deepEqual(await history(),fixed);
    }
    assert.deepEqual(r.mac.log,['B','C','D','E','F','G','A','B']);
    await sleep(1750);assert.equal(r.recall.round,null);assert.match(await text(r,top('codex')),/→ A/);
    assert.deepEqual(r.errors,[]);
  });
  await t.test('Workspace ninth slot toggles history only if desktop 9 is absent',async st=>{
    const r=await rig(st);
    await r.hold(r.key(1),40);await r.hold('[data-slot="2"]',40);await sleep(160);
    for(const n of [3,2,3]){
      await r.hold('.grid>:nth-child(9)',40);await sleep(150);
      assert(await r.page.$('.cell.cur[data-slot="'+n+'"]'));
    }
    assert.deepEqual(r.sent(),['goto.2','back','back','back']);
    r.helper.count=9;r.helper.direct=Array(9).fill(true);r.gw.refresh();await sleep(160);
    await r.hold('[data-slot="9"]',40);assert.equal(r.sent().at(-1),'goto.9');
    r.helper.direct[8]=false;r.gw.refresh();await sleep(160);
    assert(await r.page.$('[data-slot="9"].off'));assert.equal(await r.page.$('[data-act="ws.back"]'),null);
  });

  await t.test('four agents expose separate terminal and GUI controls on the same screen', async st => {
    const r = await rig(st, { places: [['dsh-tui','DSHA'],['dsh-tui','DSHB']] });
    await r.tick(300);
    assert.equal((await r.page.$$('[data-act="desktop.open"]')).length, 4);
    await r.hold(top('dsh-tui'), 40); await sleep(120);
    assert.deepEqual(r.mac.log, ['DSHA']);
    await r.hold('[data-act="desktop.open"][data-cli="claude"]', 40); await sleep(120);
    assert(r.sent().includes('app'));
    assert.equal((await r.page.$$('[data-act="recall.next"]')).length, 4);
    assert.deepEqual(r.errors, []);
  });
  await t.test('Recall: a tap goes at once, repeats walk back, the preview shows the next target', async st => {
    const r = await rig(st, { places: CODEX }); assert.match(await text(r, top('codex')), /Codex→ B/);
    await r.hold(top('codex'), 40); await r.page.waitForFunction(s=>document.querySelector(s)?.textContent.includes('→ C'), top('codex'), {timeout:1200}); assert.deepEqual(r.mac.log, ['B']); assert.match(await text(r, top('codex')), /→ C/); assert(await r.page.$('.cell.top.round[data-cli="codex"]'));
    await r.hold(top('codex'), 40); await sleep(80); await r.hold(top('codex'), 40); await sleep(80); assert.deepEqual(r.mac.log, ['B', 'C', 'D']); assert.match(await text(r, '#toast'), /已到 D · 桌面 1/);
    await sleep(1750); assert.equal(await r.page.$('.cell.top.round'), null, 'a pause ends the round'); assert.match(await text(r, top('codex')), /→ C/); assert.deepEqual(r.errors, []);
  });
  await t.test('Recall: burst taps keep the last intent and show no error', async st => {
    const r = await rig(st, { places: CODEX }); r.mac.delay = 150; for (let i = 0; i < 3; i++) await r.hold(top('codex'), 20); await sleep(700);
    assert.equal(r.mac.log[0], 'B'); assert.equal(r.mac.log.at(-1), 'D'); assert.equal(r.mac.most, 1); assert.equal(await r.page.$('.cell.fail'), null); assert(!/bad/.test(await r.page.getAttribute('#toast', 'class')));
  });
  await t.test('Recall: 499 ms switches, 500 ms opens all places on release; sliding off does neither', async st => {
    const r = await rig(st, { places: CODEX }); await r.hold(top('codex'), 499); await sleep(60); assert.deepEqual(r.mac.log, ['B']); r.recall.interrupt();
    await r.hold(top('codex'), 600, 'up', { x: 500 }); assert.equal(await r.mode(), '智能体'); await r.ev(top('pi'), 'down', r.at()); await r.tick(500); assert.match(await text(r, '#toast'), /松开/); assert.equal(await r.mode(), '智能体', 'opens on release only'); await r.ev(top('pi'), 'cancel', r.at() + 510); assert.equal(await r.mode(), '智能体'); r.skip(1000);
    await r.hold(top('codex'), 500); assert.equal(await r.mode(), 'Codex'); assert.equal((await r.page.$$('[data-act="recall.go"]')).length, 4); assert.deepEqual(r.mac.log, ['B'], 'a hold never switches'); await r.hold(r.key(0), 40); assert.equal(await r.mode(), '智能体');
  });
  await t.test('Recall: a project goes straight there; quit sessions and new ones only by their own key', async st => {
    const r = await rig(st, { places: [...CODEX, ['pi', 'P']] }); r.mac.quit(r.mac.insts.find(i => i.project === 'C')); await r.recall.watch(); await sleep(60); await r.tick(300);
    assert(!/C/.test((await r.page.$$eval('[data-act="recall.go"]', l => l.map(e => e.querySelector('strong').textContent))).join())); assert.equal(await r.page.$('[data-act="recall.resume"]'), null, 'nothing on the main grid starts a process');
    await r.hold('[data-act="recall.go"][data-c="2"]', 40); await sleep(80); assert.deepEqual(r.mac.log, ['B']); assert.deepEqual(r.mac.opened, []);
    await r.hold(top('claude'), 40); assert(await r.page.$('[data-act="recall.new"][data-cli="claude"]')); assert.deepEqual(r.mac.opened, []); await r.hold(r.key(0), 40); await r.tick(300);
    await r.hold(top('codex'), 520); await r.tick(300); await r.page.click('#restoreList');await r.page.click('[data-resume="0"]'); await sleep(80); assert.equal(r.mac.opened.length, 1); assert.equal(r.mac.opened[0].do, 'resume'); assert.equal(await r.mode(), '智能体');
    await r.page.click('#more');await r.page.click('[data-show="codex"]'); await r.tick(300); await r.hold('[data-act="recall.new"]', 40);await r.page.click('#yesNew'); await sleep(80); assert.equal(r.mac.opened[1].do, 'launch'); assert.deepEqual(r.errors, []);
  });
  await t.test('Recall: a cell that changed under the finger ignores that tap; pushes wait while a finger is down', async st => {
    const r = await rig(st, { places: CODEX }); await r.tick(300); const second = () => r.page.textContent('.agents [data-act="recall.go"][data-c="2"] strong'); assert.equal(await second(), 'C');
    await r.ev('.agents [data-act="recall.go"][data-c="2"]', 'down', r.at()); r.mac.front = r.mac.insts.find(i => i.project === 'D'); await r.recall.watch(); await sleep(60); assert.equal(await second(), 'C', 'no redraw while pressed'); await r.ev('.agents [data-act="recall.go"][data-c="2"]', 'up', r.at() + 40); await sleep(80); assert.deepEqual(r.mac.log, ['C'], 'the place that was shown'); r.skip(1000);
    await r.hold('.agents [data-act="recall.go"][data-c="2"]', 40); assert.deepEqual(r.mac.log, ['C']); assert.match(await text(r, '#toast'), /刚刚变化/); await r.tick(260); await r.hold('.agents [data-act="recall.go"][data-c="2"]', 40); await sleep(80); assert.equal(r.mac.log.length, 2);
  });
  await t.test('Recall: more than sixteen places are paged; another key or a lost link ends the round', async st => {
    const r = await rig(st, { places: Array.from({ length: 18 }, (_, i) => ['claude', 'P' + i]) }); await r.hold(top('claude'), 520); assert.equal((await r.page.$$('[data-act="recall.go"]')).length, 16); await r.hold('[data-act="page"]', 40); assert.equal((await r.page.$$('[data-act="recall.go"]')).length, 2);
    await r.hold(r.key(0), 40); await r.hold(top('claude'), 40); await sleep(60); assert.equal(r.recall.round.cli, 'claude'); await r.hold(r.key(3), 40); await sleep(40); assert.equal(r.recall.round, null);
    await r.hold(r.key(0), 40); await r.hold(top('claude'), 40); await sleep(60); for (const ws of r.gw.wss.clients) ws.terminate(); await sleep(60); assert.equal(r.recall.round, null);
  });
  await t.test('a rejected phrase shows why and what it would have sent', async st => {
    const r = await rig(st); r.helper.reply.phrase = { status: 'rejected', reason: 'has_draft' }; await r.hold(r.key(2), 50); await r.hold('[data-slot="6"]', 50); assert.match(await r.page.textContent('#toast'), /草稿.*继续/); assert(await r.page.$('.cell.fail'));
  });
});
