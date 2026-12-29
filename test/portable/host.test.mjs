import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Phone} from '../client.mjs';
import {startPortable} from '../../server/portable.mjs';

async function rig(t,live=false){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9-portable-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const h=await startPortable({dir,port:0,live});
 t.after(()=>h.close());
 assert.equal(h.gw.server.address().address,'127.0.0.1');
 const p=new Phone(h.gw);
 const id=await p.pair(h.gw,h.devices.newCode());
 const {state}=await p.auth(id);
 assert.equal(state.portable.dry,!live);
 assert.equal(state.inputV1,true);
 assert.equal(state.portable.platform,process.platform==='win32'?'windows':process.platform==='darwin'?'macos':process.platform);
 return p;
}
test('pair, authenticate, dry-run, reject unavailable commands',async t=>{
 const p=await rig(t);
 for(const [a,args] of [['input.key',{code:8,mods:2}],['pad.tap'],['pad.move',{dx:2,dy:-3}],['pad.nav',{count:2,dir:'left'}],['pad.dragStart'],['pad.dragEnd']]){
   assert.equal((await p.do(a,args)).reason,'dry_run',a);
 }
 for(const [a,args] of [['agent.select',{slot:1}],['dictate',{phase:'toggle'}],['lock'],['ws.goto',{slot:1}]]){
   assert.equal((await p.do(a,args)).reason,'unbound',a);
 }
 assert.equal((await p.do('ws.left')).reason,process.platform==='win32'?'dry_run':'unbound');
});
test('isolated Xvfb only', {skip:process.platform!=='linux'||process.env.NT9_TEST_XVFB!=='1'}, async t=>{
 const p=await rig(t,true);
 assert.equal((await p.do('input.key',{code:0,mods:0})).status,'dispatched');
 p.req('pad.move',{dx:16,dy:-7});
 assert.equal((await p.do('pad.tap')).status,'dispatched');
 assert.equal((await p.do('pad.dragStart')).status,'dispatched');
 assert.equal((await p.do('pad.tap')).reason,'busy');
 p.ws.close();
 await p.closed;
});
