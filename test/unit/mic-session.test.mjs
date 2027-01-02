import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forwardMic,micReply} from '../../server/mic-session.mjs';

function fixture(available=true){
 const c={},accepted=[],sent=[];
 const audio=available?{message(peer,x){
  assert.equal(peer,c);
  accepted.push([x.op,x.sid]);
 }}:null;
 function send(peer,m){
  assert.equal(peer,c);
  micReply(c,m);
  sent.push(m);
 }
 return {c,accepted,sent,reply:(event,sid)=>send(c,{type:'mic',event,sid}),
  op:(op,sid,extra)=>forwardMic(c,{op,sid,...extra},audio,send)};
}

test('rapid restart isolates late audio, release and delayed terminal replies',()=>{
 const {op,reply,accepted}=fixture();
 op('start',1);op('stop',1);op('start',2);
 op('start',1);op('start',2);op('data',1);op('stop',1);
 reply('end',1);reply('error',1);reply('ready',2);
 op('data',2);reply('level',2);op('stop',2);
 op('data',2);op('stop',2);op('start',2);
 assert.deepEqual(accepted,[['start',1],['stop',1],['start',2],['data',2],['stop',2]]);
});

test('BLE compact frames require the active ID, no untagged or malformed fallback',()=>{
 const {op,accepted}=fixture();
 const packet={a:['AAAA'],i:1};
 for(const sid of [0,-1,0.1,'1',true,null,Number.MAX_SAFE_INTEGER+1]){
  op('start',sid);op(undefined,sid,packet);
 }
 op(undefined,1,packet);op('data',1);op('start',1);
 op('data');op('stop');op('start');op('host',2);op(undefined,1);op('unknown',1,packet);
 op(undefined,1,packet);op('stop',1);op(undefined,1,packet);
 assert.deepEqual(accepted,[['start',1],['data',1],['stop',1]]);
});

test('a concurrent attempt cannot take ownership or replay a rejected start',()=>{
 const {op,accepted,sent}=fixture();
 op('start',10);op('start',11);op('stop',11);op('data',11);
 op('data',10);op('stop',10);op('start',11);op('start',12);
 assert.deepEqual(accepted,[['start',10],['data',10],['stop',10],['start',12]]);
 assert.deepEqual(sent,[{type:'mic',event:'busy',sid:11}]);
});

test('failed attempts retire their own ID and permit a fresh start',()=>{
 for(const event of ['busy','driver','capture','error','timeout','end']){
  const {op,reply,accepted}=fixture();
  op('start',1);reply(event,1);op('data',1);op('stop',1);op('start',1);op('start',2);
  assert.deepEqual(accepted,[['start',1],['start',2]],event);
 }
 const {op,sent}=fixture(false);
 op('start',1);op('start',2);
 assert.deepEqual(sent,[1,2].map(sid=>({type:'mic',event:'unavailable',sid})));
});

test('legacy connection, explicit host selection and independent reconnect',()=>{
 const {op,accepted}=fixture();
 op('start');op('data');op('stop');
 op('start',5);op('probe');op('data',5);op('host');op('data',5);op('stop',5);
 op('start');op('start',4);
 assert.deepEqual(accepted,[['start',undefined],['data',undefined],['stop',undefined],
  ['start',5],['probe',undefined],['data',5],['host',undefined]]);
 const next=fixture();next.op('start',1);
 assert.deepEqual(next.accepted,[['start',1]]);
});

test('rejected upgrade keeps an in-flight legacy session stoppable',()=>{
 const {c,op,accepted,sent}=fixture();
 op('start');c.mic={};op('start',1);op('data');op('stop');c.mic=null;
 op('start',1);op('start',2);
 assert.deepEqual(accepted,[['start',undefined],['data',undefined],['stop',undefined],['start',2]]);
 assert.deepEqual(sent,[{type:'mic',event:'busy',sid:1}]);
});
