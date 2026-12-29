import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {LeoRecall} from '../../server/leo-recall.mjs';
test('Leo shares Recall order and checks focus without forwarding host paths',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9-r61-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const rows=['a','b','c'].map((k,i)=>({instance:'nt9-resume-'+k,session:k,id:'codex',cwd:'/private/work/'+k,modified:i+1}));
 const state={focused:1,windows:rows.slice(0,2).map((a,i)=>({class:'St',win:i+1,tags:1<<i,instance:a.instance}))};
 const leo={apps:[{id:'codex',bin:'codex',instance:'nt9-codex'}],read:async()=>state,
  run:async(m,alive,app,launch)=>{assert.equal(launch,false);state.focused=state.windows.find(w=>w.instance===app.instance).win;return {status:'confirmed'}}};
 const r=new LeoRecall(leo,dir);r.catalog=async()=>rows;t.after(()=>r.stop());
 const v=await r.state();
 assert.equal(v.leoRecall.clis[1].places.length,3);
 assert.equal(v.leoRecall.clis[1].queue.length,2);
 assert.ok(!JSON.stringify(v).includes('/private/'));
 assert.equal((await r.next('codex')).status,'confirmed');assert.equal(state.focused,2);
 assert.equal((await r.next('codex')).status,'confirmed');assert.equal(state.focused,1);
 const a=r.here;state.windows.shift();state.focused=null;
 assert.equal((await r.go(a)).reason,'place_exited');
 assert.equal((await r.resume('badslot1')).reason,'place_gone');
});
