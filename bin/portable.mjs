import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import readline from 'node:readline';
import path from 'node:path';
import {stateDir} from '../server/config.mjs';
import {startPortable} from '../server/portable.mjs';

const {values:{live,leo,port,lan}}=parseArgs({options:{lan:{type:'string'},leo:{type:'boolean'},live:{type:'boolean',default:false},port:{type:'string',default:'9909'}}});
if(!Number.isInteger(+port)||+port<1||+port>65535) throw Error('Invalid port');
const host=await startPortable({dir:path.join(leo?path.join(stateDir(),'leo'):stateDir(),live?'portable-live':'portable-dry'),port:+port,live,leo,lan,tlsDir:path.join(stateDir(),leo?"leo":"","tls")});
const {gw,devices}=host;
if(leo&&live)console.log('NT9 Build 13.3 · Leo USB onboarding');
let ble;
if(leo&&live&&process.env.NT9_BLE==='1'){
 const {enablePairHelp}=await import('../server/ble-assist.mjs');
 if(gw.usb)enablePairHelp(gw,msg=>console.log(msg));
 const {attachBLE}=await import('../server/ble.mjs');
 let current,child,timer,stopped=false,delay=2000;
 function launch(){
  const started=Date.now();
  child=spawn(fileURLToPath(new URL('./leo-ble',import.meta.url)),[],{stdio:['pipe','pipe','inherit']});
  current=attachBLE(gw,child,msg=>console.log(msg));
  // A restarted helper must observe the same deadline, never renew a code.
  if(devices.code?.expires>Date.now())send('code '+devices.code.expires);
  child.once('close',()=>{
   if(stopped)return;
   if(Date.now()-started>60000)delay=2000;
   console.log('BLE restart in '+delay+'ms');
   timer=setTimeout(launch,delay);
   delay=Math.min(30000,2*delay);
  });
 }
 launch();
 function send(line){if(!stopped&&child.stdin.writable)child.stdin.write(line+'\n')}
 ble={code:expires=>send('code '+expires),stop(){stopped=true;clearTimeout(timer);current.stop()}};
 gw.on('ble_setup',()=>send('arm'));
}
const desktop=leo&&live&&!!process.env.DISPLAY;
if(desktop && gw.usb && process.env.NT9_SERVICE==='1'){
 const {configureLeoUsb}=await import('../server/leo-usb-enroll.mjs');
 configureLeoUsb(gw);
}
let dialog;
function dismiss(){const prev=dialog;dialog=null;prev?.kill()}
function show(value,waiting){
 dismiss();
 const child=dialog=spawn(fileURLToPath(new URL('./leo-pair',import.meta.url)),[],{stdio:['pipe','pipe','inherit']});
 child.stdin.on('error',()=>{});
 const addr='USB   http://localhost:'+(process.env.NT9_USB_FORWARD_PORT||gw.port)+'/r6'+(lan?'\nWi-Fi   '+gw.origins[0]+'/r6':'');
 child.stdin.end(JSON.stringify({verify:!!waiting,usb:!!waiting?.usb,value,addr,allowBLE:devices.code?.allowBLE,expires:devices.code?.expires}));
 let result='';
 child.stdout.on('data',b=>result+=b);
 child.on('error',()=>console.error('NT9 desktop dialog unavailable'));
 child.on('close',()=>{
   if(dialog!==child)return;
   dialog=null;
   if(waiting){if(gw.waiting===waiting)gw.confirm(result.trim()==='yes');return}
   ble?.code(0);
   if(devices.code?.value===value)devices.code=null;
   if(result.trim()==='refresh'&&!gw.waiting)pair();
 });
}
function pair(){
 if(gw.waiting)return;
 const code=devices.newCode({allowBLE:desktop&&!!ble});
 if(desktop){ble?.code(devices.code.expires);show(code)}
 else console.log('Pair at http://localhost:'+(process.env.NT9_USB_FORWARD_PORT||gw.port)+'/#p='+code);
}
if(desktop){
 gw.on('pair_wait',()=>ble?.code(0));
 gw.on('pair_gone',dismiss);
 gw.on('paired',dismiss);
}
console.log(gw.config.hostName, gw.origins[0],'· p pair / y approve / n deny / r revoke all / q quit');
if(live) console.log('Remote input goes to the active window. Avoid sensitive windows. No password-field detection.');
gw.on('pair_wait',w=>desktop?show(w.check,gw.waiting):console.log('Verify phone number before approving',w.check));
gw.on('online',()=>console.log('Connected'));
gw.on('offline',()=>console.log('Disconnected'));
gw.on('fault',e=>console.error(e.message));
// Service mode has no interactive stdin. Only open the normal local
// pairing dialog. The user still verifies the phone's six-digit check.
if(desktop && process.env.NT9_SERVICE==='1')process.on('SIGUSR2',pair);
if(!devices.list.length)pair();
const lines=readline.createInterface({input:process.stdin});
let stopping=false;
async function stop(){
 if(stopping)return;
 stopping=true;dismiss();
 lines.close();
 ble?.stop();await host.close();
}
for(const s of ['SIGINT','SIGTERM'])process.on(s,stop);
if(process.env.NT9_SERVICE!=='1')lines.on('close',stop);
lines.on('line',line=>{
 const k=line.trim().toLowerCase();
 if(k==='p')pair();
 if(k==='y'||k==='n'){dismiss();gw.confirm(k==='y')}
 if(k==='r')gw.revoke('all');
 if(k==='q')stop();
});
