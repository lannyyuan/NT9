import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {settleInput} from '../../server/doubao-route.mjs';
import {microphone} from '../../server/mic.mjs';
import {forwardMic,micReply} from '../../server/mic-session.mjs';

test('a live NT9 latch is stopped once and the picker waits for actual idle',async()=>{
 const calls=[],states=[true,true,true,true,false];
 const actions={macToggleAt:Date.now()-5000,dictate:async op=>{calls.push(op);return {detail:{sent:op}}}};
 assert.equal(await settleInput(actions,async()=>states.shift(),()=>true,async()=>{}),true);
 assert.deepEqual(calls,['toggle']);assert.equal(states.length,0);assert.equal(actions.macToggleAt,0);
});
test('idle, unreadable and unrelated capture never trigger a toggle',async()=>{
 for(const [state,expected] of [[false,true],[true,false],[null,false]]){
  const a={dictate:()=>assert.fail('must not toggle')};
  assert.equal(await settleInput(a,async()=>state,()=>true,async()=>{}),expected);
 }
});
test('Intel handoff waits out 1.2s late start and 1.7s release tail, sends a single stop',async()=>{
 let clock=10800,stop=0,calls=0;
 const actions={macToggleAt:10000,dictate:async op=>{calls++;stop=clock;return {detail:{sent:op}}}};
 const state=async()=>clock>=11200&&(!stop||clock-stop<1700);
 assert.ok(await settleInput(actions,state,()=>true,async ms=>clock+=ms,()=>clock));
 assert.equal(calls,1);assert.ok(clock>=stop+1700);assert.equal(actions.macToggleAt,0);
});
test('a long release tail settles without a second hotkey, cancellation aborts polling',async()=>{
 let clock=0;
 const actions={dictate:()=>assert.fail('unexpected toggle')};
 assert.ok(await settleInput(actions,async()=>clock<1716,()=>true,async ms=>clock+=ms,()=>clock));
 assert.ok(clock>=1716&&clock<2300);
 clock=0;
 assert.equal(await settleInput(actions,async()=>true,()=>clock<200,async ms=>clock+=ms,()=>clock),false);
 assert.ok(clock<310);
});
async function until(ok){
 for(let i=0;i<300;i++){if(ok())return;await delay(10)}
 assert.fail('mic event missing');
}
function fixture(t,result='routed',tail='0.34'){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9-gate-')),bin=path.join(dir,'mic');
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.writeFileSync(bin,[
  '#!/bin/sh','case "$1" in','--probe) exit 0;;','--doubao-active) exit 14;;','--wait-input) ;;','*) exit 2;;','esac',
  ...(result==='retry'?['if ! test -f "$0.once"; then touch "$0.once"; echo ready; read cmd || exit 0; echo "capture busy"; exit 16; fi']:[]),
  'echo ready','read cmd || exit 0','test "$cmd" = route || exit 3','sleep 0.063',
  'echo "'+(result==='retry'?'routed':result)+'"',(result==='routed'||result==='retry')?'while read frame; do echo level 1 9; done':'exit 14',
  'sleep '+tail,'echo padding 9600 1920','echo output 2880 0 0 0 0 9'
 ].join('\n'),{mode:0o700});
 const c={},calls=[],log=[],actions={config:{dictate:{mode:'dual'}},dictate:async op=>{calls.push(op);return {detail:{sent:'start'}}}};
 const send=(client,m)=>{micReply(client,m);log.push(m)};
 const records=[];const a=microphone(bin,actions,send,{metrics:{write:x=>records.push(x)},route:async to=>{calls.push(to);return true}});
 const op=(op,sid,rest={})=>forwardMic(c,{op,sid,...rest},a,send);
 t.after(()=>{c.gone=true;a.stop(c)});
 return {op,calls,log,a,actions,records};
}
test('no ready or frames when the BlackHole reader is absent',async t=>{
 const {op,log,a,calls}=fixture(t,'capture timeout');
 op('start',1);await until(()=>calls.includes('press'));
 op('data',1,{i:1,a:['AQ==']});
 await until(()=>log.length>0&&!a.stats().active);
 assert.deepEqual(log.map(x=>[x.sid,x.event]),[[1,'capture']]);
 assert.equal(a.stats().receivedFrames,0);assert.equal(a.stats().capture,'timeout');
 assert.deepEqual(calls,['phone','press','cancel','press','cancel']);
 assert.equal(a.stats().attempt,2);
});
test('a stale picker retries once without a second mobile session or early audio',async t=>{
 const {op,log,a,calls,records}=fixture(t,'retry','0.01');
 op('start',7);await until(()=>a.stats()?.firstFailure==='busy');
 op('data',7,{i:1,a:['AQ==']});assert.equal(a.stats().packets,0);
 await until(()=>log.length);assert.deepEqual(log.map(x=>[x.sid,x.event]),[[7,'ready']]);
 op('data',7,{i:1,a:['AQ==']});await until(()=>log.length>1);op('stop',7,{gesture:'tap'});
 await until(()=>records.length);
 assert.deepEqual(calls,['phone','press','cancel','press','cancel']);
 const [r]=records;
 assert.equal(r.attempt,2);assert.equal(r.capture,'verified');assert.equal(r.gesture,'tap');
 assert.equal(r.receivedFrames,1);assert.equal(r.initialPaddingMs,200);assert.equal(r.endPaddingMs,40);
 assert.equal(r.kind,'capture');assert.ok(!JSON.stringify(r).includes('AQ=='));
});
test('release during retry cancels the second press',async t=>{
 const {op,log,a,calls}=fixture(t,'retry','0.01');
 op('start',8);await until(()=>a.stats()?.firstFailure==='busy');
 op('stop',8);await until(()=>!a.stats().active);
 assert.deepEqual(calls,['phone','press','cancel']);assert.deepEqual(log.map(x=>x.event),['end']);
});
test('unknown capture state never triggers blind replay',async t=>{
 const {op,log,a,calls}=fixture(t,'capture unknown');
 op('start',9);await until(()=>log.length&&!a.stats().active);
 assert.deepEqual(calls,['phone','press','cancel']);assert.equal(log[0].event,'capture');
});
for(const gap of [202,224])test('real repeat interval '+gap+'ms drains previous key before re-opening',async t=>{
 const {op,log,a,calls}=fixture(t);
 op('start',1);await until(()=>log.some(x=>x.event==='ready'));
 op('data',1,{i:1,a:['AQ==']});await until(()=>log.some(x=>x.event==='level'));
 op('stop',1);await delay(gap);op('start',2);op('stop',1);
 await until(()=>log.some(x=>x.sid===2&&x.event==='ready'));
 assert.deepEqual(calls,['phone','press','cancel','press']);
 op(undefined,2,{i:1,a:['AQ==']});await until(()=>log.some(x=>x.sid===2&&x.event==='level'));
 assert.equal(a.stats().capture,'verified');assert.equal(a.stats().receivedFrames,1);
 op('host');await until(()=>log.some(x=>x.event==='host'&&x.ok));
 assert.deepEqual(calls,['phone','press','cancel','press','cancel','mac']);
 assert.deepEqual(log.slice(0,6).map(m=>[m.sid,m.event]),[[1,'ready'],[1,'level'],[1,'end'],[2,'ready'],[2,'level'],[2,'end']]);
});
test('release during a pending key-down releases once and cannot arm a new session',async t=>{
 const {op,actions,log,calls,a}=fixture(t,'routed','0.01');
 let finish;
 actions.dictate=async k=>{calls.push(k);if(k==='press')await new Promise(r=>finish=r);return {detail:{sent:'start'}}};
 op('start',3);await until(()=>finish);op('stop',3);finish();
 await until(()=>calls.includes('cancel')&&!a.stats().active);
 assert.deepEqual(calls,['phone','press','cancel']);
 assert.deepEqual(log.map(m=>[m.sid,m.event]),[[3,'end']]);
});
