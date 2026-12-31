import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import {microphone} from '../../server/mic.mjs';

async function until(fn) {
 for (let i=0;i<150;i++) {if(fn())return; await wait(10)}
 assert.fail('phone mic event timeout');
}

async function fixture(t) {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9-test-'));
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
 const exe=path.join(dir,'fixture');
 fs.writeFileSync(exe,[
  '#!/bin/sh','if [ "$1" = "--probe" ]; then exit 0; fi','echo ready',
  'while read frame; do echo "level 1 45"; done',
  'sleep 0.1','echo "output 5760 960 1 1 0 42"'
 ].join('\n'),{mode:0o700});
 const commands=[],events=[],c={};
 const actions={config:{dictate:{mode:'dual'}},dictate:async p=>{commands.push(p);return {detail:{sent:'start'}}}};
 const service=microphone(exe,actions,(_,m)=>events.push(m));
 const op=(op,data={})=>service.message(c,{op,...data});
 op('start');await until(()=>events.some(m=>m.event==='ready'));
 return {op,c,commands,events,service};
}

test('mic sequence gaps and output counters are local, and normal release waits for buffered tail',async t=>{
 const {op,commands,events,service}=await fixture(t);
 op('data',{a:['AQ=='],i:1});op('data',{a:['Ag=='],i:3});
 await until(()=>events.some(m=>m.event==='level'));
 op('stop');assert.deepEqual(commands,['press']);
 await until(()=>!service.stats().active);
 assert.deepEqual(commands,['press','cancel']);
 const s=service.stats();
 assert.equal(s.packets,2);assert.equal(s.receivedFrames,2);assert.equal(s.missingPackets,1);
 assert.equal(s.renderedMs,120);assert.equal(s.silenceMs,20);
 assert.equal(s.outputPeak,42);assert.equal(s.inputPeak,45);
 assert.equal(s.recoveries,1);assert.equal(s.underflows,1);
 assert.ok(!JSON.stringify(s).includes('AQ=='));
 assert.ok(!events.some(m=>m.event==='output'));
});
test('disconnect releases the dictation key immediately and exactly once',async t=>{
 const {c,service,commands}=await fixture(t);
 c.gone=true;service.stop(c);
 assert.deepEqual(commands,['press','cancel']);
 await until(()=>!service.stats().active);assert.equal(commands.length,2);
});
test('duplicate sequence fails closed without waiting for a tail',async t=>{
 const {op,commands,service}=await fixture(t);
 op('data',{i:1,a:['AQ==']});op('data',{i:1,a:['AQ==']});
 assert.deepEqual(commands,['press','cancel']);assert.equal(service.stats().reason,'error');
 await until(()=>!service.stats().active);
});
