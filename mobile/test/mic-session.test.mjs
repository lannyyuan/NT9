import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
for(const platform of ['ios','android']){
 const html=read('../build/'+platform+'/assets/4.html');
 function block(from,to){
  const i=html.indexOf(from),j=html.indexOf(to,i+1);
  assert.ok(i>=0&&j>i,from);return html.slice(i,j);
 }
 // Exercise the actual main-frame gestures, packetizer and BLE queue, plus
 // the shared script included inline on Android and loaded separately on iOS.
 const source=block('class BluetoothLink extends','\n}')+'\n}\n'+block('const send0=','\n')+'\n'+
  block('function keyDown(','function tapKey(')+block('let mic=null;','function prefsReply(')+
  (platform==='ios'?read('../shared/PhoneAudio.js'):block('// Runs in the bundled main frame','\n})();')+'\n})();')+
  '\nws=Object.assign(Object.create(BluetoothLink.prototype),link); const w=ws;'+
  block('w.micSession=m.micSession===1;', '\n')+
  '\nwindow.active=()=>mic;window.seed=n=>{micSequence=n};';
 async function fixture({mtu=141,version=1}={}){
  const packets=[],traces=[],notes=[],timers=new Set(),tracks=[];
  let encoder,choice='1';
  const rx={
   writeAudio(raw){assert.ok(raw.length<=mtu);packets.push({...JSON.parse(Buffer.from(raw)),fast:raw.length})},
   writeValueWithResponse(raw){packets.push(JSON.parse(Buffer.from(raw)))}
  };
  const c={EventTarget,te:new TextEncoder(),medium:'ble',conn:'0123456789ab',live:true,ws:null,
   link:{readyState:1,payload:244,depth:0,queue:Promise.resolve(),device:{audioMtu:mtu,mtu:244},rx},
   m:{micSession:version},android:platform==='android',postNative:(op,v)=>traces.push([op,v]),
   press:null,pad:null,dirty:false,lastWs:0,T:{longMs:500},navSlide(){},near:()=>true,
   begin(el,e,kind){c.press={el,id:e.pointerId,t:e.timeStamp,kind}},
   end(){const p=c.press;c.press=null;return p},
   document:{getElementById:()=>null,querySelector:()=>({classList:{add(){},remove(){}}})},
   t:x=>x,toast:(msg,bad)=>notes.push([msg,bad]),store:{get:()=>choice,set:(_,v)=>{choice=v}},
   $:()=>null,voiceState(){},mediumLabel(){},S:{},sheetWelcome(){},sheetSettings(){},
   sheet:{},MutationObserver:class{observe(){}},b64:a=>Buffer.from(a).toString('base64'),
   setTimeout(fn,ms){const timer={fn,ms};timers.add(timer);return timer},
   clearTimeout:timer=>timers.delete(timer),
   navigator:{mediaDevices:{async getUserMedia(){
    const track={stopped:false,stop(){this.stopped=true}};tracks.push(track);
    await c.gate;
    return {getAudioTracks:()=>[track],getTracks:()=>[track]};
   }}},
   AudioData:class{},AudioContext:class{
    resume(){return Promise.resolve()}
    createMediaStreamSource(){return {connect(){}}}
    createGain(){return {gain:{},connect(){}}}
    createScriptProcessor(){return {connect(){},disconnect(){}}}
    close(){return Promise.resolve()}
   },AudioEncoder:class{
    static async isConfigSupported(){return {supported:true}}
    constructor(o){encoder=o}
    close(){}configure(){}
   }};
  c.window=c;runInNewContext(source,c);await flush();
  const down=t=>c.keyDown(4,{dataset:{},closest:()=>null},{pointerId:1,timeStamp:t});
  const up=t=>c.release({pointerId:1,timeStamp:t});
  const frame=()=>encoder.output({byteLength:51,copyTo:b=>b.fill(3)});
  return {c,down,up,frame,packets,traces,notes,timers,tracks,choice:()=>choice};
 }

 for(const [gap,tap,late] of [[224,64,106],[202,107,116]]){
  for(const inject of [false,true])test(platform+' hold → tap +'+gap+'ms, '+(inject?'late end +'+late+'ms':'control'),async()=>{
   const {c,down,up,frame,packets,tracks,timers,traces}=await fixture();
   down(0);await flush();c.micReply({event:'ready',sid:1});frame();up(900);
   await c.ws.queue;
   assert.equal(c.active(),null);assert.equal(tracks[0].stopped,true);
   if(!inject)c.micReply({event:'end',sid:1});
   let allow;c.gate=new Promise(resolve=>{allow=resolve});
   await wait(gap);down(900+gap);
   await wait(tap);up(900+gap+tap);
   await wait(late-tap);
   if(inject)c.micReply({event:'end',sid:1});
   assert.equal(c.active()?.sid,2);assert.ok(!c.active().sent);
   allow();await flush();
   if(inject){
    const before=traces.length;
    for(const event of ['ready','level','end','busy','timeout','driver','error','capture']){
     c.micReply({event,sid:1,peak:90});c.micReply({event});
    }
    assert.equal(traces.length,before);assert.ok(!c.active().ready);
   }
   c.micReply({event:'ready',sid:2});frame();await c.ws.queue;
   if(inject)c.micReply({event:'end',sid:1});
   assert.ok(c.active()?.ready);
   down(2000);up(2050);await c.ws.queue;
   assert.deepEqual(packets.map(p=>[p.op??'data',p.sid]),[
    ['start',1],['data',1],['stop',1],['start',2],['data',2],['stop',2]
   ]);
   assert.equal(tracks.length,2);assert.ok(tracks.every(t=>t.stopped));
   assert.equal(timers.size,0);assert.equal(c.active(),null);
  });
 }
 for(const mtu of [141,212])test(platform+' tagged BLE audio fits '+mtu+' bytes',async()=>{
  const {c,frame,packets}=await fixture({mtu});
  c.seed(99998);await c.micStart(false);c.micReply({sid:99999,event:'ready'});
  c.active().seq=1233;frame();if(mtu===212)frame();c.micStop();await c.ws.queue;
  assert.deepEqual(packets.map(p=>p.sid),[99999,99999,99999]);
  const p=packets[1];assert.equal(p.fast,mtu);assert.equal(p.conn,c.conn);assert.equal(p.i,1234);
  assert.equal(p.op,undefined);assert.equal(p.a.length,mtu===141?1:2);
 });
 test(platform+' legacy host, route/host replies and late pre-start end',async()=>{
  const {c,choice,frame,packets,tracks}=await fixture({version:0});
  // A stale reply may not change a saved source. Exercise both real requests.
  c.micReply({event:'host',ok:true});assert.equal(choice(),'1');
  c.switchMic(false);await c.ws.queue;
  c.micReply({event:'route',ok:true});assert.equal(choice(),'1');
  c.micReply({event:'host',ok:true});assert.equal(choice(),'0');
  c.nt9RequestMic=done=>done(true);
  c.switchMic(true);await c.ws.queue;
  c.micReply({event:'route',ok:true});
  assert.equal(choice(),'1');assert.equal(tracks.length,0);
  assert.deepEqual(packets.splice(0).map(p=>p.op),['host','probe']);
  const started=c.micStart(false);c.micReply({event:'end'});await started;
  c.micReply({event:'route',ok:false});c.micReply({event:'ready'});
  frame();c.micStop();await c.ws.queue;
  assert.deepEqual(packets.map(p=>p.op),['start','data','stop']);
  assert.ok(packets.every(p=>!('sid' in p)));
 });
 test(platform+' failed activation and interruptions release capture without restarting',async()=>{
  const {c,notes,timers,tracks}=await fixture();
  for(const [event,key] of [['busy','busy'],['capture','capture'],['timeout','silent'],['error','interrupted'],
    ['early','early'],['deadline','timeout'],['ended','interrupted']]){
   await c.micStart(false);
   const {sid,wait}=c.active();
   if(event==='early')c.micStop('mic.phoneStopped');
   else if(event==='deadline')wait.fn();
   else if(event==='ended'){c.micReply({event:'ready',sid});tracks.at(-1).onended()}
   else c.micReply({event,sid});
   assert.deepEqual(notes.at(-1),['mic.'+key,true]);
   assert.equal(c.active(),null);assert.equal(timers.size,0);assert.ok(tracks.at(-1).stopped);
   c.micReply({event:'ready',sid});await c.ws.queue;
   assert.equal(c.active(),null);
  }
  assert.equal(tracks.length,7);
 });
}
