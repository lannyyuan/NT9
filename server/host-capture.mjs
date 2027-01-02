import {setTimeout as delay} from 'node:timers/promises';

// Only authenticated Mac Mic gestures enter this observer. Phone Mic owns
// its separate route and key lifetime, even though both use Actions.dictate.
export function cancelHostCapture(c){
 c.hostCapture?.abort();
 c.hostCapture=null;
}

export function hostCapture(c,m,{actions,active,record,send,wait=delay,now=Date.now}){
 const tap=m.phase==='toggle',start=tap||m.phase==='press';
 const ticket=c.hostCapture=new AbortController();
 const valid=()=>!ticket.signal.aborted&&!c.gone&&!c.mic&&!c.routing&&c.hostCapture===ticket;
 const pause=ms=>wait(ms,undefined,{signal:ticket.signal});
 let at=now(),attempt=1,before=null,possibleStop=false;
 const log=event=>record({kind:'capture',source:'host',phase:m.phase,gesture:tap?'tap':'hold',
   event,attempt,ms:Math.max(0,now()-at)});
 function fail(event){
  if(!valid())return;
  log(event);
  send(c,{type:'mic',event:'host-capture',id:m.id,ok:false});
 }
 // Never toggle from an unknown baseline. A second tap, an existing
 // listener or a pending stop may mean "stop", even if it just went idle.
 async function prepare(){
  if(!start)return true;
  const keys=actions.dictationKeys();
  if(tap?keys.hotkey!=='rightalt+space':keys.holdHotkey!=='rightalt')return true;
  possibleStop=tap&&!!actions.macToggleAt&&now()-actions.macToggleAt<150000;
  before=await active();
  return valid();
 }
 async function verify(){
  const bound=actions.talk?.bound;
  const owned=()=>valid()&&(tap?!actions.talk?.on:actions.talk?.on&&actions.talk.bound===bound);
  // On Monterey an existing device binding can stay active even when
  // NT9 is idle. A hold must start from observed idle to claim a new read.
  // Still send the user's key, but do not replay or claim verified capture.
  if(!tap&&before!==false)return log(before===true?'preexisting':'unknown');
  if(tap&&(possibleStop||before!==false)){
   await pause(260);
   if(!owned())return;
   const state=await active();
   if(!owned())return;
   if(state===false)actions.macToggleAt=0;
   log(state===true?'active':state===false?'stopped':'unknown');
   return;
  }
  for(;attempt<=2;attempt++){
   // M4 normally opens in 50–130 ms. Require sustained idle before a
   // single retry. An observed reader, even transient, forbids replay.
   for(const ms of [150,170,190]){
    await pause(ms);
    if(!owned())return;
    const state=await active();
    if(!owned())return;
    if(state===null)return fail('unknown');
    if(state){
     await pause(70);
     if(!owned())return;
     const stable=await active();
     if(!owned())return;
     if(stable===true)return log('verified');
     return fail(stable===false?'interrupted':'unknown');
    }
   }
   if(attempt===2||now()-at>1500){
    if(tap)actions.macToggleAt=0;
    return fail('timeout');
   }
   if(tap){
    if(actions.dictationKeys().hotkey!=='rightalt+space')return fail('changed');
    log('retry');
    const r=await actions.dictate('toggle');
    if(!owned())return;
    if(r?.detail?.sent!=='toggle')return fail('rejected');
   }else{
    // Preserve the logical hold so a concurrent release/disconnect always
    // sends key-up. Keep the binding from this specific physical gesture.
    const pulse=phase=>actions.helper.call('hotkey',{key:bound.holdHotkey,phase});
    const up=await pulse('up');
    if(!owned())return;
    if(up.status!=='dispatched')return fail('rejected');
    await pause(120);
    if(!owned())return;
    const idle=await active();
    if(!owned())return;
    if(idle!==false||now()-at>1500)return fail(idle?'interrupted':'timeout');
    log('retry');
    const down=await pulse('down');
    if(!owned())return;
    if(down.status!=='dispatched')return fail('rejected');
   }
  }
 }
 function dispatched(result){
  at=now();
  const sent=result?.detail?.sent;
  log(sent||'not-sent');
  if(!valid()||!start||sent!==(tap?'toggle':'start'))return;
  // Non-Doubao bindings (e.g. Typeless) must never be replayed based
  // on a different app's capture state.
  if((tap?actions.dictationKeys().hotkey:actions.talk?.bound?.holdHotkey)!==(tap?'rightalt+space':'rightalt'))return;
  return verify().catch(()=>fail('unknown'));
 }
 return {prepare,dispatched};
}
