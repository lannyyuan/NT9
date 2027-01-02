import {Gateway} from '../../server/gateway.mjs';
import {Devices,authMessage} from '../../server/devices.mjs';
import {tmpdir} from 'node:os';
import {EventEmitter} from 'node:events';
import {once} from 'node:events';
import {mkdtempSync} from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const dir=mkdtempSync(tmpdir()+'/nt9-usb-'),devices=new Devices(dir);
const actions={state:async()=>({portable:{leo:true}}),linkLost(){}};
const gw=new Gateway({devices,config:{hostName:'NT9 · Leo'},actions,workspaceFile:dir+'/names'});
gw.port=9909;gw.usbOrigin='http://localhost:9911';
// Model the physical USB check without an ADB device.
const plugged=async()=>true;
gw.usbEnrollment='leo-v1';
gw.usbPresent=plugged;
const {publicKey,privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const key=publicKey.export({type:'spki',format:'der'}).toString('base64');
let time=Date.now();gw.now=()=>time;
const open=(usb=false,origin=gw.usbOrigin,returning=false)=>{
 time+=3000;
 const socket=Object.assign(new EventEmitter(),{readyState:1,frames:[],send(v){this.frames.push(JSON.parse(v))},close(){this.emit('close')},terminate(){},push(m){this.emit('message',JSON.stringify({v:1,...m}))}});
 gw.open(socket,origin,returning,usb);
 return socket;
};
const req={type:'pair',code:'',name:'Test',key,usbEnroll:1};
for(const [origin,ret] of [[gw.usbOrigin,false],['https://localhost:9999',false],['nt9:ble:v1',false],['usb>lan',true]]){
 const s=open(false,origin,ret);s.push(req);assert.equal(s.frames.at(-1).type,'bye');
}
console.log('rejected non-USB, LAN, BLE, return');
for(const fail of ['no cable','cancel','removed','timeout','closed','accept']){
 const s=open(true);gw.usbPresent=async()=>fail!=='no cable';s.push(req);
 await new Promise(r=>setImmediate(r));
 if(fail==='no cable'){assert.equal(s.frames.at(-1).type,'bye');continue}
 assert.equal(s.frames.at(-1).type,'pair_wait');assert.equal(devices.list.length,0);
 if(fail==='removed')gw.usbPresent=async()=>false;
 if(fail==='closed')s.close();
 if(fail==='timeout')gw.bye(gw.waiting.c,'pair_timeout');
 await gw.confirm(fail!=='cancel');
 assert.equal(devices.list.length,fail==='accept'?1:0);s.close();
 console.log('checked',fail);
}
gw.usbPeer='00:11:22:33:44:55';
const device=devices.list[0].id;
for(const [origin,ret] of [[gw.usbOrigin,false],['nt9:ble:v1',false],[gw.usbOrigin+'>https://localhost:9999',true]]){
 const s=open(origin===gw.usbOrigin,origin,ret);
 const sig=crypto.sign('sha256',Buffer.from(authMessage(origin,s.frames[0].nonce,device)),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64');
 s.push({type:'auth',device,sig});await new Promise(r=>setImmediate(r));
 assert.equal(s.frames.at(-1).type,'ready');assert.equal(!!s.frames.at(-1).usbPeer,origin===gw.usbOrigin);s.close();
}
assert.equal(devices.list.length,1);console.log('one enrollment, three independent session checks passed');
