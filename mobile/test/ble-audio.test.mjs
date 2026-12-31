import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
for(const platform of ['ios','android']){
const html=readFileSync(new URL('../build/'+platform+'/assets/4.html',import.meta.url),'utf8');
function block(from,to){
 const i=html.indexOf(from),j=html.indexOf(to,i+1);
 assert.ok(i>=0&&j>i);return html.slice(i,j);
}
const source=block('class BluetoothLink extends','\n}')+'\n}\n'+block('const send0=','\n')+'\n'+
 block('function postNative(','function nativeHost(')+block('let radio=null,','Object.defineProperty(navigator,')+
 block('let mic=null;','function prefsReply(')+
 '\nconst d=peer("mock");radio=d;ws=Object.assign(Object.create(BluetoothLink.prototype),{readyState:1,depth:0,queue:Promise.resolve(),payload:20,device:d,rx:d});';
for(const mtu of [0,20,140,141,182,211,212,244])test(platform+' native audio path, MTU '+mtu,async()=>{
 const output=[],stages=[];
 let encoder;
 const t={EventTarget,te:new TextEncoder(),Date,console,
   postNative(){},navigator:{mediaDevices:{getUserMedia:async()=>{
    const track={stop(){}};
    return {getAudioTracks:()=>[track],getTracks:()=>[track]};
   }}},expectedBT:'NT9-I',ws:null,conn:'0123456789ab',nativeConfig:{platform},
   generation:7,paused:false,live:true,medium:'ble',setTimeout,clearTimeout,
   t:x=>x,toast(){},voiceState(){},mediumLabel(){},$:()=>null,
   b64:data=>Buffer.from(data).toString('base64'),
   document:{querySelector:()=>({classList:{add(){},remove(){}}})},
   AudioData:class{},AudioContext:class{
    resume(){return Promise.resolve()}
    createMediaStreamSource(){return {connect(){}}}
    createGain(){return {gain:{},connect(){}}}
    createScriptProcessor(){return {connect(){},disconnect(){}}}
    close(){return Promise.resolve()}
   },AudioEncoder:class{
    constructor(e){encoder=e}
    close(){}configure(){}
   },
   webkit:{messageHandlers:{nt9:{postMessage(m){
    const [op,v,token]=JSON.parse(m);
    if(op==='micStage'){stages.push(v);return}
    output.push([op,Buffer.from(v,'base64')]);
    queueMicrotask(()=>t.radioEvent('ok',op==='write'?'244':'',token));
   }}}}
 };
 if(platform==='android')t.NT9={post:t.webkit.messageHandlers.nt9.postMessage};
 t.window=t;
 runInNewContext(source,t);
 t.radioEvent('audio-mtu','244',6);
 assert.equal(t.ws.device.audioMtu,undefined);
 if(mtu)t.radioEvent('audio-mtu',String(mtu),7);
 await t.micStart(false);await t.ws.queue;
 t.micReply({event:'ready'});
 const frame={byteLength:51,copyTo:bytes=>bytes.fill(3)};
 for(let i=0;i<180;i++){encoder.output(frame);await t.ws.queue}
 t.micStop();await t.ws.queue;
 const fast=output.filter(([op])=>op==='audio');
 const chunk=mtu>=212?2:1;
 assert.equal(fast.length,mtu>=141?180/chunk:0);
 for(const [,raw] of fast){
  assert.ok(raw.length<=mtu);assert.equal(raw.at(-1),10);
  const packet=JSON.parse(raw);
  assert.equal(packet.type,'mic');assert.equal(packet.op,'data');
  assert.equal(packet.conn,t.conn);assert.equal(packet.a.length,chunk);
 }
 const all=Buffer.concat(output.map(x=>x[1])).toString().trim().split('\n').map(x=>JSON.parse(x));
 assert.equal(all.shift().op,'start');assert.equal(all.pop().op,'stop');
 assert.equal(output[0][0],'write');assert.equal(output.at(-1)[0],'write');
 assert.equal(all.flatMap(x=>x.a).length,180);
 assert.ok(all.every((x,i)=>x.i===i+1));
 assert.deepEqual(stages,[]);
});
}
