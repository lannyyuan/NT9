// Stream IDs are local to an authenticated connection. Never reuse an ID,
// including when a previous start was refused or timed out.
const terminal = new Set(['busy','driver','capture','unavailable','error','timeout','end']);
export function micReply(c,m){
 if(m.sid && m.sid===c.micSid && terminal.has(m.event))c.micSid=null;
}

export function forwardMic(c,x,audio,send){
 // undefined = legacy, null = tagged and idle, positive = current attempt.
 const {op,sid}=x;
 if(op==='host'||op==='probe'){
  if(sid!==undefined)return;
  if(op==='host'&&c.micSid)c.micSid=null;
 }else if(sid===undefined){
  if(c.micSid!==undefined || !['start','data','stop'].includes(op))return;
 }else{
  if(!Number.isSafeInteger(sid)||sid<=0)return;
  if(op==='start'){
   if(sid<=(c.lastMicSid||0))return;
   c.lastMicSid=sid;
   // A legacy stream must retain its untagged stop during an upgrade.
   if(c.micSid || (c.micSid===undefined && (c.mic||c.routing)))
    return send(c,{type:'mic',event:'busy',sid});
   c.micSid=sid;
  }else{
   if(sid!==c.micSid)return;
   // BLE saves one field so a tagged audio packet still fits the same MTU.
   if(op===undefined&&Array.isArray(x.a))x.op='data';
   else if(op==='stop')c.micSid=null;
   else if(op!=='data')return;
  }
 }
 if(!audio)return send(c,{type:'mic',event:'unavailable',...(sid?{sid}:{})});
 return audio.message(c,x);
}
