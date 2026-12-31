import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
// Mac-only opt-in: installation of the local signed/compiled helper enables it.
// Serialize UI operations, including a disconnect during an unfinished switch.
export function doubaoRoute(dir,exe=path.join(dir,'bin','nt9-doubao')){
 const state=path.join(dir,'doubao-prev');
 if(process.platform!=='darwin'||!fs.existsSync(exe))return null;
 return async mode=>{
  try{await run(exe,[mode,state],{timeout:6000});return true}
  catch{return false}
 };
}
export function withRoute(audio,switchTo,send,canRoute){
 let tail=Promise.resolve(),owner=null,rev=0;
 const enqueue=mode=>tail=tail.then(()=>switchTo(mode)).catch(()=>false);
 const restore=()=>{owner=null;return enqueue('mac')};
 const reply=(c,event,ok)=>{if(!c.gone)send(c,{type:'mic',event,ok})};
 const stop=(c,explicit=false)=>{
  if(c.routing){c.routing=false;++rev;if(owner===c&&!explicit)restore()}
  audio.stop(c);
  if(c.gone&&owner===c)restore();
 };
 return {stop,drain:()=>tail,message(c,x){
  if(x.op==='stop'){stop(c);return}
  if(x.op==='host'){
   // Reconcile actual input even after a reconnect or a legacy session
   // with no saved route. Only the helper can confirm the selected device.
   stop(c,true);
   const token=++rev;
   restore().then(ok=>{if(token===rev)reply(c,'host',ok)});
   return;
  }
  const probe=x.op==='probe';
  if(!probe&&(x.op!=='start'||x.test===true))return audio.message(c,x);
  if(c.routing||c.mic)return reply(c,'busy',false);
  if(!probe&&owner===c)return audio.message(c,x);
  if(probe&&Date.now()-(c.lastProbe||0)<900)return reply(c,'route',false);
  if(probe)c.lastProbe=Date.now();
  if(!canRoute())return reply(c,probe?'route':'driver',false);
  const token=++rev;
  c.routing=true;owner=c;
  enqueue('phone').then(ok=>{
   if(token!==rev||c.gone)return;
   c.routing=false;
   if(!ok){restore();return reply(c,probe?'route':'driver',false)}
   if(probe)reply(c,'route',true);
   else audio.message(c,x);
  });
 }};
}
