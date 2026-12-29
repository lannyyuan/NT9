import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../../client/index.html',import.meta.url),'utf8');
const code=src.slice(src.indexOf('class BluetoothLink'),src.indexOf('function detach(){'));
function fixture(){
 let now=0;
 const frames=[],errors=[];
 const Link=vm.runInNewContext(code+';BluetoothLink',{EventTarget,MessageEvent,te:new TextEncoder(),TextDecoder,queueMicrotask,Date:{now:()=>now}});
 const link=Object.assign(Object.create(Link.prototype),{depth:0,queue:Promise.resolve(),readyState:1,payload:244,
  onmessage:e=>errors.push(JSON.parse(e.data)),rx:{writeValueWithResponse:async d=>frames.push(d)}});
 const send=(id,action='ws.goto')=>link.send(JSON.stringify({v:1,type:'req',action,id:'connection.'+id,slot:1,t:now}));
 return {link,send,frames,errors,tick:n=>now+=n}
}
test('BLE workspace writes preserve every frame and do not batch across another action',async()=>{
 const {link,send,frames}=fixture();
 send(1);send(2);send(3,'ws.back');send(4);send(5);await link.queue;
 assert.equal(frames.length,3);
 assert.ok(frames.every(f=>f.length<=244));
 assert.deepEqual(frames.flatMap(f=>new TextDecoder().decode(f).trim().split('\n').map(x=>JSON.parse(x).id)),[1,2,3,4,5].map(n=>'connection.'+n));
});
test('stale unsent workspace writes are rejected without sending or closing BLE',async()=>{
 const {link,send,frames,tick,errors}=fixture();
 send(1);send(2);tick(1700);await link.queue;
 assert.equal(frames.length,0);assert.equal(link.readyState,1);
 assert.deepEqual(errors.map(e=>[e.id,e.reason]),[['connection.1','expired'],['connection.2','expired']]);
 send(3);await link.queue;assert.equal(frames.length,1);
});
