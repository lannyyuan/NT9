import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {doubaoRoute,withRoute,doubaoActive,settleInput} from './doubao-route.mjs';
import {setTimeout as delay} from 'node:timers/promises';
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
export function microphone(bin,actions,send,options={}){
 if(!bin)return null;
 const enabled=()=>actions.voice?.ready||actions.config?.dictate?.mode==='dual';
 const routed=()=>spawnSync(bin,['--probe'],{timeout:1500}).status===0;
 let busy=null,latest=null,lastKeyUp=0;
 const reply=(c,m,event,detail={})=>send(c,{type:'mic',event,...(m.sid?{sid:m.sid}:{}),...detail});
 // The previous writer and its async key-up must both finish before a new
 // press. The previous UI 'end' only acknowledged receipt of stop.
 async function prepare(c,valid,explicit){
  const tail=busy;
  if(tail&&!await Promise.race([tail.done,delay(2300,false,{ref:false})]))return false;
  if(!explicit)return true;
  if(c.chain)await c.chain;
  // A live picker preview isn't a latched dictation. With no NT9-owned
  // shortcut to finish, the native helper still requires a fresh reader.
  if(!actions.talk?.on&&!actions.macToggleAt){
   // Intel: the reader outlived key-up by ~230ms, then discarded an
   // immediate re-press. Keep the attempt pending during that window.
   const remaining=lastKeyUp+600-Date.now();
   if(remaining>0)await delay(remaining);
   if(lastKeyUp && Date.now()-lastKeyUp<2300){
    if(!await settleInput(actions,()=>doubaoActive(bin),valid))return false;
   }
   return valid();
  }
  return settleInput(actions,()=>doubaoActive(bin),valid);
 }
 // Only aggregate counters are returned over the local control socket.
 function release(m){
  clearTimeout(m.tail);
  if(!m.down)return;
  m.down=false;
  const up=()=>actions.dictate('cancel').catch(()=>{}).then(()=>{if(m.gate)lastKeyUp=Date.now()});
  m.release=m.pressing?m.pressing.then(up):up();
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
  const proc=m.proc;
  if(proc?.exitCode===null){
   proc.stdin.end();
   const kill=setTimeout(()=>proc.kill(),2200);kill.unref();
  }
  m.stats.reason=why;
  // Keep the dictation key held through a bounded normal audio tail only.
  if(m.down&&m.ready&&why==='end'&&!c.gone){
   m.tail=setTimeout(()=>release(m),650);m.tail.unref();
  }else release(m);
  if(!c.gone)reply(c,m,why,{n:m.frames,peak:m.peak});
 }
 function arm(c,m){
  clearTimeout(m.watch);m.watch=setTimeout(()=>{if(c.mic===m)stop(c,'timeout')},(actions.voice||m.gate)&&!m.ready?4500:1600);m.watch.unref();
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
   const gate=!!route&&!test;
   if(busy||c.mic||actions.voice?.on||actions.talk?.on||(!gate&&Date.now()-(c.lastMic||0)<800))return reply(c,x,'busy');
   c.lastMic=Date.now();
   if(!test&&(!enabled()||!routed()))return reply(c,x,'driver');
   latest={startedAt:new Date().toISOString(),active:true,test,sid:x.sid,capture:gate?'waiting':undefined,packets:0,missingPackets:0,
    receivedFrames:0,maxGapMs:0,inputPeak:0,outputPeak:0};
   const m=c.mic=busy={stats:latest,frames:0,peak:0,seq:0,started:Date.now(),test,gate,sid:x.sid};
   m.done=new Promise(resolve=>{m.finish=resolve});
   m.max=setTimeout(()=>stop(c,'end'),test?6500:150000);m.max.unref();
   m.stats.attempt=1;
   launch(c,m);return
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
 function launch(c,m){
   const {test,gate}=m;
   const proc=m.proc=spawn(bin,test?['--meter']:gate?['--wait-input']:[],{stdio:['pipe','pipe','ignore'],
    ...(actions.voice?{env:{...process.env,NT9_CAPTURE_BINARY:actions.voice.binary||''}}:{})});
   const current=()=>c.mic===m&&m.proc===proc&&!c.gone;
   const fail=()=>{if(current())stop(c,'error')};
   proc.stdin.on('error',fail);proc.on('error',fail);
   proc.once('close',async code=>{
    // A failed first key-down can leave only the picker's old reader.
    // Retry once, before ready and before any frame, holding the same SID.
    if(current()&&m.retry){
     clearTimeout(m.watch);release(m);await m.release;
     await delay(600);
     if(current()&&!actions.talk?.on&&enabled()&&routed()){
      m.retry=false;m.stats.attempt=2;m.stats.capture='waiting';
      return launch(c,m);
     }
     if(current())stop(c,'capture');
    }
    fail();release(m);
    Object.assign(m.stats,{active:false,exit:code,elapsedMs:Date.now()-m.started});
    if(gate)options.metrics?.write?.({kind:'capture',source:'phone',...m.stats});
    if(actions.voice)console.log('NT9 Phone Mic stats '+JSON.stringify(m.stats));
    await m.release;
    if(busy===m)busy=null;
    m.finish(true);
   });
   arm(c,m);
   readline.createInterface({input:proc.stdout}).on('line',async line=>{
    if(line.startsWith('output ')){output(m,line);return}
    if(/^padding [0-9]+ [0-9]+$/.test(line)){
     const [,first,last]=line.split(' ').map(Number);
     m.stats.initialPaddingMs=first/48;m.stats.endPaddingMs=last/48;return;
    }
    if(!current())return;
    if(gate&&/^capture (busy|unknown|timeout|lost)$/.test(line)){
     m.stats.capture=line.slice(8);
     if(!m.ready&&!m.stats.packets&&m.stats.attempt===1&&['timeout','busy'].includes(m.stats.capture)){
      m.stats.firstFailure=m.stats.capture;m.retry=true;return;
     }
     stop(c,'capture');return;
    }
    if(line==='ready'||line==='routed'){
     if(!test&&line==='ready'){
      m.down=true;
      m.pressing=actions.dictate('press').catch(()=>null);
      const r=await m.pressing;
      m.pressing=null;
      if(c.mic!==m)return;
      if(r?.detail?.sent!=='start')return fail();
      if(actions.voice||gate){m.proc.stdin.write('route\n');arm(c,m);return}
     }
     if(gate){
      if(!m.down||line!=='routed')return fail();
      m.stats.capture='verified';m.stats.captureMs=Date.now()-m.started;
     }
     m.ready=true;arm(c,m);reply(c,m,'ready');return
    }
    if(!/^level [0-9]+ [0-9]+$/.test(line))return;
    const [,n,level]=line.split(' ');m.frames=+n;m.peak=Math.max(m.peak,Math.min(100,+level));
    m.stats.inputPeak=m.peak;
    reply(c,m,'level',{n:+n,peak:Math.min(100,+level)});
   });
 }
 const route=options.route??(actions.dictationKeys && !actions.voice && (MAC_RUNTIME
  ? doubaoRoute(stateDir(),path.join(MAC_RUNTIME,'nt9-doubao'))
  : doubaoRoute(path.dirname(path.dirname(bin)))));
 const audio=route?withRoute({message,stop,prepare},route,send,()=>enabled()&&routed()):{message,stop};
 return {...audio,doubao:!!route,stats:()=>latest&&{...latest}};
}
