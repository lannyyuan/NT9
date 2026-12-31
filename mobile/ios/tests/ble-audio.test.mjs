import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../../build/ios/assets/2.html',import.meta.url),'utf8');
const begin=html.indexOf('class BluetoothLink extends');
const src=html.slice(begin,html.indexOf('\n}',begin)+2);
for(const mtu of [20,182,244])test('iOS audio writes at negotiated limit '+mtu,async()=>{
 const drops=[];
 const ctx={EventTarget,te:new TextEncoder(),Date,console,postNative:(op,v)=>drops.push([op,v])};
 runInNewContext(src+';globalThis.Link=BluetoothLink',ctx);
 const link=Object.create(ctx.Link.prototype);
 let now=0,max=0,n=0,text='',ack;
 const step=async()=>{now+=30;ack?.();ack=null;await new Promise(r=>setImmediate(r))};
 ctx.Date={now:()=>now};
 Object.assign(link,{readyState:1,depth:0,queue:Promise.resolve(),payload:20,device:{mtu},rx:{
  async writeValueWithResponse(bytes){max=Math.max(max,bytes.length);n++;text+=Buffer.from(bytes).toString();await new Promise(r=>{ack=r})}
 }});
 const frames=[];
 for(let i=1;i<=20;i++){
  const s=JSON.stringify({type:'mic',op:'data',conn:'0123456789abcdef',i,a:['A'.repeat(68),'B'.repeat(68)]});
  frames.push(s);link.send(s);await new Promise(r=>setImmediate(r));
  for(let j=0;j<4;j++)await step();
 }
 for(let i=0;i<100&&link.depth;i++)await step();
 assert.equal(link.depth,0);
 await link.queue;
 console.log({mtu,n,max,packets:text.split('\n').length-1});
 assert.ok(max<=mtu);
 if(mtu>=182)assert.equal(text,frames.join('\n')+'\n');
 else assert.ok(drops.some(([op,s])=>op==='micStage'&&s==='drop-stale'));
});
