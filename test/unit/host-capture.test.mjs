import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cancelHostCapture,hostCapture} from '../../server/host-capture.mjs';

function fixture(phase,states=[],options={}){
 const c={},keys=[],samples=[],events=[],taps=[];
 if(phase==='press'&&!options.key)states.unshift(Object.hasOwn(options,'before')?options.before:false);
 let clock=0;
 const bound={holdHotkey:options.key??'rightalt',hotkey:'rightalt+space'};
 const actions={
  talk:{on:phase==='press',bound},macToggleAt:options.latch||0,
  dictationKeys:()=>bound,
  async dictate(op){taps.push(op);return {detail:{sent:'toggle'}}},
  helper:{async call(op,{key,phase}){
   assert.equal(op,'hotkey');assert.equal(key,bound.holdHotkey);
   keys.push(phase);
   if(options.cancelAfterUp&&phase==='up')cancelHostCapture(c);
   return {status:'dispatched'};
  }}
 };
 const check=hostCapture(c,{id:'request.4',phase},{
  actions,active:async()=>{assert.ok(states.length,'unexpected HAL probe');return states.shift()},
  record:m=>samples.push(m),send:(_,m)=>events.push(m),
  wait:async ms=>{clock+=ms;options.advance?.(c,clock)},now:()=>clock
 });
 async function run(){
  if(!await check.prepare())return;
  const sent=phase==='press'?'start':phase==='toggle'?'toggle':'stop';
  if(sent==='toggle')actions.macToggleAt=1;
  await check.dispatched({detail:{sent}});
 }
 return {run,c,keys,taps,actions,samples,events};
}
test('M4 dispatched hold without capture gets one release/repress and verifies actual input',async()=>{
 const f=fixture('press',[false,false,false,false,true,true]);
 await f.run();
 assert.deepEqual(f.keys,['up','down']);
 assert.deepEqual(f.samples.map(r=>r.event),['start','retry','verified']);
 assert.equal(f.samples.at(-1).attempt,2);
 assert.equal(f.events.length,0);
});
test('a working hold sends no extra keys, a release does not probe',async()=>{
 const f=fixture('press',[true,true]);
 await f.run();assert.deepEqual(f.keys,[]);
 assert.equal(f.samples.at(-1).event,'verified');
 for(const phase of ['release_held','cancel','release']){
  const ended=fixture(phase);await ended.run();
  assert.equal(ended.samples[0].phase,phase);
  assert.deepEqual(ended.keys,[]);
 }
});
test('late-starting or transient capture and unknown input never trigger replay',async()=>{
 for(const [states,last] of [[[false,false,true,true],'verified'],[[true,false],'interrupted'],[[null],'unknown']]){
  const f=fixture('press',states);await f.run();
  assert.deepEqual(f.keys,[]);assert.equal(f.samples.at(-1).event,last);
 }
});
test('release, superseding key, phone switch and disconnect cancel retries',async()=>{
 for(const stop of [cancelHostCapture,c=>c.routing=true,c=>c.mic={},c=>c.gone=true]){
  const f=fixture('press',[false,false],{advance:(c,t)=>{if(t>=500)stop(c)}});
  await f.run();
  assert.deepEqual(f.keys,[]);assert.deepEqual(f.events,[]);
 }
 const f=fixture('press',[false,false,false],{cancelAfterUp:true});
 await f.run();assert.deepEqual(f.keys,['up']);assert.deepEqual(f.events,[]);
});
test('a tap starting from observed idle may retry once, a stop or live input never does',async()=>{
 const f=fixture('toggle',[false,false,false,false,true,true]);
 await f.run();assert.deepEqual(f.taps,['toggle']);assert.equal(f.samples.at(-1).event,'verified');
 for(const [before,after,latch] of [[true,false,0],[true,true,0],[false,false,1],[null,false,0]]){
  const stop=fixture('toggle',[before,after],{latch});await stop.run();
  assert.deepEqual(stop.taps,[]);assert.deepEqual(stop.events,[]);
  if(!after)assert.equal(stop.actions.macToggleAt,0);
 }
 const late=fixture('toggle',[false,false,false,true,true]);await late.run();
 assert.deepEqual(late.taps,[]);assert.equal(late.samples.at(-1).event,'verified');
});
test('two unsuccessful attempts give one matching error, no raw content in telemetry',async()=>{
 for(const phase of ['press','toggle']){
  const f=fixture(phase,Array(7).fill(false));await f.run();
  assert.deepEqual(f.events,[{type:'mic',event:'host-capture',id:'request.4',ok:false}]);
  assert.equal(f.samples.at(-1).event,'timeout');
  assert.equal(f.samples.at(-1).attempt,2);
  assert.equal(f.samples.filter(r=>r.event==='retry').length,1);
  assert.deepEqual(Object.keys(f.samples[0]).sort(),['attempt','event','gesture','kind','ms','phase','source']);
 }
});
test('Monterey already bound input or indeterminate baseline does not prove a new hold',async()=>{
 for(const before of [true,null]){
  const f=fixture('press',[],{before});await f.run();
  assert.deepEqual(f.keys,[]);assert.deepEqual(f.events,[]);
  assert.deepEqual(f.samples.map(m=>m.event),['start',before?'preexisting':'unknown']);
 }
});
test('a different configured hold key is never retried from Doubao state',async()=>{
 const f=fixture('press',[],{key:'rightctrl'});await f.run();
 assert.deepEqual(f.keys,[]);assert.deepEqual(f.events,[]);
});
