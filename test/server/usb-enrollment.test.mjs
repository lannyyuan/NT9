import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Gateway} from '../../server/gateway.mjs';
import {Devices} from '../../server/devices.mjs';
import {Phone,keypair} from '../client.mjs';

// Real loopback requests, in-memory cable status and temporary identities.
async function rig(t,kind) {
  const dir=mkdtempSync(join(tmpdir(),'nt9-bridge-'));
  const devices=new Devices(dir);
  const actions={state:async()=>({}),linkLost(){}};
  const gw=await new Gateway({config:{hostName:'fixture'},actions,devices}).listen(0);
  t.after(async()=>{await gw.close();rmSync(dir,{recursive:true,force:true})});
  const origin='http://localhost:'+gw.port;
  gw.usbOrigin=origin;
  gw.usbEnrollment=kind;
  gw.usbPresent=async()=>true;
  const phone=()=>new Phone(gw,{origin,host:'localhost:'+gw.port});
  const attempt=async()=>{
    gw.nextUsbRequest=0;
    const p=phone(),k=keypair();
    const hello=await p.type('challenge');
    assert.equal(hello.micSession,1);
    p.nonce=hello.nonce;
    p.send({type:'pair',name:'test',key:k.pub,code:'',usbEnroll:1});
    return {p,k};
  };
  return {devices,gw,attempt};
}

for(const mode of ['m4-v1','leo-v1',undefined]){
  test('USB enrollment header and cable guard '+(mode??'disabled'),async t=>{
    const {gw,attempt,devices}=await rig(t,mode);
    const r=await fetch(gw.origins[0]+'/nt9-link',{method:'HEAD'});
    assert.equal(r.status,204);
    assert.equal(r.headers.get('x-nt9-enroll'),mode??null);
    gw.usbPresent=async()=>!mode;
    const {p}=await attempt();
    await p.type('bye');
    assert.equal(devices.list.length,0);
  });
}
test('M4 only accepts the exact request rechecked by its USB dialog',async t=>{
  const {gw,attempt,devices}=await rig(t,'m4-v1');
  const old=await attempt();
  await old.p.type('pair_wait');
  const stale=gw.waiting;
  assert.equal(gw.confirm(false),true);
  const {p,k}=await attempt();
  await p.type('pair_wait');
  assert.equal(gw.confirm(true),false);
  assert.equal(gw.confirm(true,stale),false);
  assert.equal(devices.list.length,0);
  assert.equal(gw.confirm(true,gw.waiting),true);
  const msg=await p.type('paired');
  const ready=await p.auth({...k,device:msg.device});
  assert.equal(ready.usbPeer,undefined);
  assert.equal(devices.list.length,1);
});
test('Leo rechecks the cable and ignores an obsolete pending reply',async t=>{
  const {gw,attempt,devices}=await rig(t,'leo-v1');
  const {p}=await attempt();
  await p.type('pair_wait');
  let finish;
  gw.usbPresent=()=>new Promise(resolve=>{finish=resolve});
  const pending=gw.confirm(true);
  assert.equal(await gw.confirm(true),false);
  assert.equal(gw.confirm(false),true);
  finish(true);
  assert.equal(await pending,false);
  assert.equal(devices.list.length,0);
});
