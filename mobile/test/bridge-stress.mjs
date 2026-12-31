import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const code=fs.readFileSync(new URL('../bridge.js',import.meta.url),'utf8');
test('1000 GATT generations, stale callbacks, timeout and host isolation',async()=>{
 const messages=[],timers=new Map();
 let seq=0;
 const context=vm.createContext({
  window:{NT9:{post:s=>messages.push(JSON.parse(s))}},navigator:{},document:{querySelector:()=>null,addEventListener(){}},
  nativeConfig:{platform:'android',hosts:[{name:'mac-M4',ble:'NT9',lan:'mac'}]},
  wifiURL:'mac',localHost:true,expectedBT:'NT9',connect(){},EventTarget,Event,atob,
  setTimeout(fn){timers.set(++seq,fn);return seq},clearTimeout(id){timers.delete(id)}
 });
 const {peer,matchesProfile}=vm.runInContext(code+'\n;({peer,matchesProfile})',context);
 const event=context.window.radioEvent;
 assert.equal(matchesProfile({host:'mac-M4',state:{}}),true);
 assert.equal(matchesProfile({host:'mac-M4',state:{portable:{leo:true}}}),false);
 assert.equal(matchesProfile({host:'NT9 · Leo',state:{}}),false);
 let old=0;
 for(let i=0;i<1000;i++){
  const d=peer('saved'),connecting=d.gatt.connect();
  const [op,id,token]=messages.at(-1);
  assert.equal(op,'connect');assert.equal(id,'saved');
  assert.ok(+token>old);
  event('lost','',old);event('ok','other',old);event('data','!',old);
  if(i%4===0){
   timers.get(seq)();
   await assert.rejects(connecting,/disconnected/);
   assert.equal(messages.at(-1)[0],'close');
  }else{
   event('ok','saved',token);
   await connecting;
   assert.equal(d.id,'saved');
   const subscribed=d.startNotifications();
   event('ok','',old);
   if(i%4===1){
    d.gatt.disconnect();
    await assert.rejects(subscribed,/closed/);
   }else{
    event('ok','',token);
    await subscribed;
    event('lost','',token);
   }
  }
  assert.equal(timers.size,0);
  old=+token;
 }
});

import {transport} from './monitor4.mjs';
test('monitor emits only known transport labels',()=>{
 for(const t of ['ble','loopback','lan'])assert.equal(transport(JSON.stringify({transport:t,extra:'ignored'})),t);
 assert.equal(transport('{"transport":null}'),'offline');
 assert.equal(transport('{"transport":"invalid"}'),'unknown');
 assert.equal(transport('bad data'),'unknown');
});
