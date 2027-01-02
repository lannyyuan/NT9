import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
const run=promisify(execFile);
// Mac-only opt-in: installation of the local signed/compiled helper enables it.
export function doubaoRoute(dir,exe=path.join(dir,'bin','nt9-doubao')){
 const state=path.join(dir,'doubao-prev');
 if(process.platform!=='darwin'||!fs.existsSync(exe))return null;
 return async mode=>{
  try{await run(exe,[mode,state],{timeout:6000});return true}
  catch{return false}
 };
}
export async function doubaoActive(bin){
 try{await run(bin,['--doubao-active'],{timeout:500});return true}
 catch(e){return e.code===14?false:null}
}
// Stop a previous NT9 hold or hands-free session BEFORE changing the picker.
// Never toggle an unrelated recording, a closing tail or an unknown input.
export async function settleInput(actions,active,valid,wait=delay,now=Date.now){
 if(!valid())return false;
 if(actions.talk?.on)await actions.dictate('cancel');
 const latch=actions.macToggleAt;
 // On a loaded Intel Mac the first reader appeared 1.2s AFTER toggle;
 // the old reader sometimes remained live for 1.7s after key-up.
 // Never assume an early idle means the just-sent shortcut was ignored.
 const start=now();
 let deadline=start+2300, consecutive=0, toggled=false;
 for(let i=0;i<36 && valid() && now()<deadline;i++){
  const on=await active();
  if(!valid()||on===null||now()>=deadline)return false;
  if(!on){
   consecutive=0;
   if(toggled||!latch||now()-latch>=1500){
    if(!toggled&&actions.macToggleAt!==latch)return false;
    actions.macToggleAt=0;return true;
   }
  }else if(!toggled&&++consecutive>=3&&latch&&actions.macToggleAt===latch&&now()-latch<150000){
   const result=await actions.dictate('toggle');
   actions.macToggleAt=0;
   if(result?.detail?.sent!=='toggle'||!valid())return false;
   toggled=true;
   deadline=Math.min(start+3600,now()+2300);
  }
  await wait(95);
 }
 return false;
}
// Serialize UI operations, including a disconnect during an unfinished switch.
export function withRoute(audio,switchTo,send,canRoute){
 let tail=Promise.resolve(),owner=null,rev=0;
 const enqueue=fn=>tail=tail.then(fn).catch(()=>false);
 const restore=(c,explicit=false)=>{
  owner=null;
  return enqueue(async()=>{
   if(audio.prepare&&!await audio.prepare(c,()=>true,explicit))return false;
   return switchTo('mac');
  });
 };
 const reply=(c,event,ok,sid)=>{if(!c.gone)send(c,{type:'mic',event,ok,...(sid?{sid}:{})})};
 const stop=(c,explicit=false)=>{
  const pending=c.routing;
  if(pending){c.routing=false;++rev}
  audio.stop(c);
  if((c.gone||pending)&&owner===c&&!explicit)restore(c);
 };
 return {stop,drain:()=>tail,message(c,x){
  if(x.op==='stop'){
   if(c.mic&&['hold','tap','cancel'].includes(x.gesture))c.mic.stats.gesture=x.gesture;
   stop(c);return
  }
  if(x.op==='host'){
   stop(c,true);
   const token=++rev;
   restore(c,true).then(ok=>{if(token===rev)reply(c,'host',ok)});
   return;
  }
  const probe=x.op==='probe';
  if(!probe&&(x.op!=='start'||x.test===true))return audio.message(c,x);
  if(c.routing||c.mic)return reply(c,probe?'route':'busy',false,x.sid);
  const select=probe||owner!==c;
  if(!select&&!audio.prepare)return audio.message(c,x);
  if(probe&&Date.now()-(c.lastProbe||0)<900)return reply(c,'route',false);
  if(probe)c.lastProbe=Date.now();
  if(!canRoute())return reply(c,probe?'route':'driver',false,x.sid);
  const token=++rev,valid=()=>token===rev&&!c.gone;
  c.routing=true;
  let prepared=false;
  if(!audio.prepare)owner=c;
  enqueue(async()=>{
   if(audio.prepare&&!await audio.prepare(c,valid,true))return false;
   prepared=true;
   if(audio.prepare&&!valid())return false;
   owner=c;
   return !select||switchTo('phone');
  }).then(ok=>{
   if(!valid())return;
   c.routing=false;
   if(!ok){
    if(prepared)restore(c);
    return reply(c,probe?'route':prepared?'driver':'capture',false,x.sid);
   }
   if(probe)reply(c,'route',true);
   else audio.message(c,x);
  });
 }};
}
