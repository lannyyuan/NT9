import {focusWindow} from '../../server/leo.mjs';
// Explicit foreground test on an idle Leo. Restore original view and focus.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {startPortable} from '../../server/portable.mjs';
import {Phone} from '../client.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import fs from 'node:fs';
import os from 'node:os';
const dir=fs.mkdtempSync(os.tmpdir()+'/nt9-leo-');
const ctl=(...args)=>execFileSync('/opt/ana/bin/neodwmctl',args.map(String),{encoding:'utf8'});
const read=()=>JSON.parse(ctl('state')).state;
const before=read();
const free=[9,8,7,6,5,4,3,2,1].find(n=>!(before.occupied&(1<<(n-1)))&&n!==before.curtag);
assert.ok(free);
assert.equal(before.view,1<<(before.curtag-1));
const h=await startPortable({port:0,live:true,leo:true,dir});
try{
 const a=h.gw.actions.leo.apps[1];
 const fixture=dir+'/probe';
 fs.writeFileSync(fixture,'#!/bin/sh\ncodex --version > '+dir+'/version\nsleep 4\n',{mode:0o700});
 a.instance='nt9-probe-'+process.pid;
 a.bin=fixture;
 const p=new Phone(h.gw);
 const id=await p.pair(h.gw,h.devices.newCode());
 const {state}=await p.auth(id);
 console.log(state.agents.map(a=>[a.name,a.enabled]),state.workspace.current);
 const go=async(action,slot)=>{
  const r=await p.do(action,slot?{slot}:{});
  console.log(action,slot,r.status,r.reason,read().curtag);
  assert.equal(r.status,'confirmed');
 };
 await go('ws.goto',free);
 await go('agent.select',2);
 const win=read().focused;
 await go('ws.back');
 assert.equal(read().view,before.view);
 await go('agent.select',2);
 assert.equal(read().focused,win);
 assert.equal(read().curtag,free);
 await go('ws.back');
 for(let i=0;i<20&&!fs.existsSync(dir+'/version');i++)await wait(100);
 console.log(fs.readFileSync(dir+'/version','utf8').trim());
 assert.ok(fs.statSync(dir+'/version').size);
}finally{
 try{
   await h.gw.actions.leo.switchTo(read(),before.curtag);
   if(before.focused&&read().focused!==before.focused)await focusWindow(before.focused);
 }finally{await h.close()}
 console.log('Restored',read().view===before.view,read().focused===before.focused);
}
