import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {doubaoRoute,withRoute} from './doubao-route.mjs';
import {MAC_RUNTIME,ROOT,stateDir} from './config.mjs';

// Optional helper. A missing codec or loopback driver must not disable the keyboard.
export function buildMic(dir){
 if(MAC_RUNTIME)return path.join(MAC_RUNTIME,'nt9-mic');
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
 let busy=null,latest=null;
 // Only aggregate counters are returned over the local control socket.
 function release(m){
  clearTimeout(m.tail);
  if(!m.down)return;
  m.down=false;
  m.release=actions.dictate('cancel').catch(()=>{});
 }
 function output(m,line){
  const values=line.split(' ').slice(1).map(Number);
  if(values.length!==6||values.some(v=>!Number.isSafeInteger(v)||v<0))return;
  const [rendered,silence,underflows,recoveries,dropped,peak]=values;
  Object.assign(m.stats,{renderedMs:rendered/48,silenceMs:silence/48,underflows,recoveries,
   droppedMs:dropped/48,outputPeak:Math.max(m.stats.outputPeak,Math.min(100,peak))});
 }
 function stop(c,why='end'){
  const m=c.mic;if(!m)return;
  c.mic=null;clearTimeout(m.watch);clearTimeout(m.max);
  m.proc.stdin.end();
  const kill=setTimeout(()=>m.proc.kill(),2200);kill.unref();
  m.stats.reason=why;
  // Keep the dictation key held through a bounded normal audio tail only.
  if(m.down&&m.ready&&why==='end'&&!c.gone){
   m.tail=setTimeout(()=>release(m),650);m.tail.unref();
  }else release(m);
  if(!c.gone)send(c,{type:'mic',event:why,n:m.frames,peak:m.peak});
 }
 function arm(c,m){
  clearTimeout(m.watch);m.watch=setTimeout(()=>stop(c,'timeout'),actions.voice&&!m.ready?4500:1600);m.watch.unref();
 }
 function message(c,x){
  if(x.op==='host'){stop(c);return send(c,{type:'mic',event:'host',ok:true})}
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
   const proc=spawn(bin,test?['--meter']:[],{stdio:['pipe','pipe','ignore'],
    ...(actions.voice?{env:{...process.env,NT9_CAPTURE_BINARY:actions.voice.binary||''}}:{})});
   latest={startedAt:new Date().toISOString(),active:true,test,packets:0,missingPackets:0,
    receivedFrames:0,maxGapMs:0,inputPeak:0,outputPeak:0};
   const m=c.mic=busy={proc,stats:latest,frames:0,peak:0,seq:0,started:Date.now(),test};
   const fail=()=>{if(c.mic===m)stop(c,'error')};
   proc.stdin.on('error',fail);proc.on('error',fail);
   proc.once('close',async code=>{
    fail();release(m);
    Object.assign(m.stats,{active:false,exit:code,elapsedMs:Date.now()-m.started});
    if(actions.voice)console.log('NT9 Phone Mic stats '+JSON.stringify(m.stats));
    await m.release;
    if(busy===m)busy=null;
   });
   arm(c,m);m.max=setTimeout(()=>stop(c,'end'),test?6500:150000);m.max.unref();
   readline.createInterface({input:proc.stdout}).on('line',async line=>{
    if(line.startsWith('output ')){output(m,line);return}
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
    if(!/^level [0-9]+ [0-9]+$/.test(line))return;
    const [,n,level]=line.split(' ');m.frames=+n;m.peak=Math.max(m.peak,Math.min(100,+level));
    m.stats.inputPeak=m.peak;
    send(c,{type:'mic',event:'level',n:+n,peak:Math.min(100,+level)});
   });
   return
  }
  const m=c.mic;if(!m?.ready)return;
  if(x.op!=='data'||!Number.isSafeInteger(x.i)||x.i<=m.seq||!Array.isArray(x.a)||!x.a.length||x.a.length>2||
    x.a.some(a=>typeof a!=='string'||!/^[A-Za-z0-9+/]{2,340}={0,2}$/.test(a)||a.length%4)||
    x.i>12+(Date.now()-m.started)/18||m.proc.stdin.writableLength>4096)return stop(c,'error');
  const now=Date.now();
  m.stats.packets++;m.stats.missingPackets+=x.i-m.seq-1;m.stats.receivedFrames+=x.a.length;
  if(m.lastData)m.stats.maxGapMs=Math.max(m.stats.maxGapMs,now-m.lastData);
  m.lastData=now;
  m.seq=x.i;arm(c,m);m.proc.stdin.write(x.a.join('\n')+'\n');
 }
 const route=actions.dictationKeys && !actions.voice && (MAC_RUNTIME
  ? doubaoRoute(stateDir(),path.join(MAC_RUNTIME,'nt9-doubao'))
  : doubaoRoute(path.dirname(path.dirname(bin))));
 const audio=route?withRoute({message,stop},route,send,()=>enabled()&&routed()):{message,stop};
 return {...audio,stats:()=>latest&&{...latest}};
}
