import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withRoute} from '../../server/doubao-route.mjs';
import {setImmediate as tick} from 'node:timers/promises';
function fixture(ok=true){
 const events=[],c={};
 const a=withRoute({message:(_,m)=>events.push(m.op),stop:()=>events.push('stop')},async mode=>{events.push(mode);return ok},(_,m)=>events.push(m.event+':'+m.ok),()=>true);
 return {events,c,a,op:op=>a.message(c,{op})};
}
test('phone and host both acknowledged after switching',async()=>{
 const {op,events}=fixture();op('probe');await tick();op('start');op('stop');op('host');await tick();
 assert.deepEqual(events,['phone','route:true','start','stop','stop','mac','host:true']);
});
test('disconnect during setup restores without late recording',async()=>{
 const {op,events,a,c}=fixture();op('start');c.gone=true;a.stop(c);await a.drain();assert.deepEqual(events,['stop','phone','mac']);
});
test('routing failure blocks key press',async()=>{
 const {op,events}=fixture(false);op('start');await tick();assert.deepEqual(events,['phone','driver:false','mac']);
});
test('release before route completion cancels delayed start',async()=>{
 const {op,events}=fixture();op('start');op('stop');await tick();assert.ok(!events.includes('start'));
});
test('explicit host selection verifies the device even with no previous owner',async()=>{
 for(const ok of [true,false]){
  const {op,events}=fixture(ok);
  op('host');assert.ok(!events.includes('host:true'));
  await tick();assert.deepEqual(events,['stop','mac','host:'+ok]);
 }
});
test('switch back during probe cancels its acknowledgement and restores once',async()=>{
 const {op,events}=fixture();op('probe');op('host');await tick();
 assert.deepEqual(events,['stop','phone','mac','host:true']);
});
test('after a disconnect, the next client verifies the host independently',async()=>{
 const {op,events,a,c}=fixture();op('probe');await tick();c.gone=true;
 a.stop(c);await a.drain();a.message({},{op:'host'});await tick();
 assert.deepEqual(events,['phone','route:true','stop','mac','stop','mac','host:true']);
});
