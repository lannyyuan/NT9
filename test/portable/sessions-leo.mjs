import {startPortable} from '../../server/portable.mjs';
import {Phone} from '../client.mjs';
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import {focusWindow} from '../../server/leo.mjs';
import fs from 'node:fs';
const dir=fs.mkdtempSync('/tmp/nt9-check-');
const h=await startPortable({port:0,dir,live:true,leo:true});
const leo=h.gw.actions.leo,before=await leo.read();
const tm=(...args)=>execFileSync('tmux',['-L','nt9-leo',...args],{encoding:'utf8'});
try{
 const p=new Phone(h.gw);
 const id=await p.pair(h.gw,h.devices.newCode());
 const {state}=await p.auth(id);
 console.log('slots',state.agents.map(a=>a.slot));
 if(before.windows.some(w=>w.tags===128&&!w.instance.startsWith("nt9-resume-"))||before.view!==1)throw Error('Need free workspace 8 and initial workspace 1');
 console.log('goto',(await p.do('ws.goto',{slot:8})).status);
 for(const a of leo.apps.slice(4)){
   const r=await p.do('agent.select',{slot:a.slot});
   if(r.status!=='confirmed')process.exitCode=1;
   console.log(a.name,a.session.slice(-8),r.status,r.reason);
 }
 await wait(8500);
 for(const a of leo.apps.slice(4)){
   try{
     const screen=tm('capture-pane','-p','-t',a.instance,'-S','-100');
     console.log(a.id,screen.trim().length,screen.match(/(?:resume[d]?|session|tokens?|context|trust|log in|error|恢复|会话|继续|信任|失败|登录|错误|权限)/ig)?.slice(0,10),tm('display-message','-p','-t',a.instance,'#{pane_current_command}').trim());
     if(!screen.trim()||/Sign in with ChatGPT/.test(screen))process.exitCode=1;
   }catch{console.log(a.id,'closed')}
 }
 console.log(dir);
}finally{
 await leo.switchTo(await leo.read(),before.curtag);
 if(before.focused)await focusWindow(before.focused);
 await h.close();
}
