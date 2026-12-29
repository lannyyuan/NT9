import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {ROOT} from './config.mjs';

// Optional helper. A missing codec or loopback driver must not disable the keyboard.
export function buildMic(dir){
 const prefix=['/opt/homebrew','/usr/local',process.env.HOME+'/homebrew'].find(d=>fs.existsSync(d+'/include/opus/opus.h'));
 if(!prefix)return null;
 const src=path.join(ROOT,'native','nt9-mic.c'),bin=path.join(dir,'bin','nt9-mic');
 if(!fs.existsSync(bin)||fs.statSync(src).mtimeMs>fs.statSync(bin).mtimeMs){
  fs.mkdirSync(path.dirname(bin),{recursive:true});
  if(spawnSync('/usr/bin/clang',['-O2','-I'+prefix+'/include','-L'+prefix+'/lib','-lopus','-framework','CoreAudio','-framework','AudioToolbox','-framework','CoreFoundation',src,'-o',bin],{timeout:30000}).status!==0)return null;
 }
 return bin;
}
export function microphone(bin,actions,send){
 if(!bin)return null;
 const enabled=()=>actions.voice?.ready||actions.config?.dictate?.mode==='dual';
 const routed=()=>spawnSync(bin,['--probe'],{timeout:1500}).status===0;
 let busy=null;
 function stop(c,why='end'){
  const m=c.mic;if(!m)return;
  c.mic=null;clearTimeout(m.watch);clearTimeout(m.max);
  m.proc.stdin.end();
  const kill=setTimeout(()=>m.proc.kill(),2200);kill.unref();
  if(m.down)actions.dictate('cancel').catch(()=>{});
  if(!c.gone)send(c,{type:'mic',event:why,n:m.frames,peak:m.peak});
 }
 function arm(c,m){
  clearTimeout(m.watch);m.watch=setTimeout(()=>stop(c,'timeout'),actions.voice&&!m.ready?4500:1600);m.watch.unref();
 }
 function message(c,x){
  if(x.op==='probe'){
   if(Date.now()-(c.lastProbe||0)<1000)return;
   c.lastProbe=Date.now();return send(c,{type:'mic',event:'route',ok:enabled()&&routed()})
  }
  if(x.op==='stop')return stop(c);
  if(x.op==='start'){
   const test=x.test===true;
   if(busy||c.mic||actions.voice?.on||actions.talk?.on||Date.now()-(c.lastMic||0)<800)return send(c,{type:'mic',event:'busy'});
   c.lastMic=Date.now();
   if(!test&&(!enabled()||!routed()))return send(c,{type:'mic',event:'driver'});
   const proc=spawn(bin,test?['--meter']:[],{stdio:['pipe','pipe','ignore']});
   const m=c.mic=busy={proc,frames:0,peak:0,seq:0,started:Date.now(),test};
   const fail=()=>{if(c.mic===m)stop(c,'error')};
   proc.stdin.on('error',fail);proc.on('error',fail);
   proc.once('close',()=>{if(busy===m)busy=null;fail()});
   arm(c,m);m.max=setTimeout(()=>stop(c,'end'),test?6500:150000);m.max.unref();
   readline.createInterface({input:proc.stdout}).on('line',async line=>{
    if(c.mic!==m||c.gone)return;
    if(line==='ready'||line==='routed'){
     if(!test&&line==='ready'){
      m.down=true;
      const r=await actions.dictate('press').catch(()=>null);
      if(c.mic!==m){await actions.dictate('cancel');return}
      if(r?.detail?.sent!=='start')return fail();
      if(actions.voice){m.proc.stdin.write('route\n');arm(c,m);return}
     }
     m.ready=true;arm(c,m);send(c,{type:'mic',event:'ready'});return
    }
    const [,n,level]=line.split(' ');m.frames=+n;m.peak=Math.max(m.peak,Math.min(100,+level));
    send(c,{type:'mic',event:'level',n:+n,peak:Math.min(100,+level)});
   });
   return
  }
  const m=c.mic;if(!m?.ready)return;
  if(x.op!=='data'||!Number.isSafeInteger(x.i)||x.i<=m.seq||!Array.isArray(x.a)||!x.a.length||x.a.length>2||
    x.a.some(a=>typeof a!=='string'||!/^[A-Za-z0-9+/]{2,340}={0,2}$/.test(a)||a.length%4)||
    x.i>12+(Date.now()-m.started)/18||m.proc.stdin.writableLength>4096)return stop(c,'error');
  m.seq=x.i;arm(c,m);m.proc.stdin.write(x.a.join('\n')+'\n');
 }
 return {message,stop};
}
