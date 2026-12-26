// Enrol only the single, already USB-authorised Android. Never click permission dialogs.
import {execFileSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';

import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('./nt9.mjs',import.meta.url));
const run=(bin,args)=>execFileSync(bin,args,{encoding:'utf8',timeout:12000,stdio:['ignore','pipe','pipe']}).trim();
const nt=(...args)=>run(process.execPath,[cli,...args]);
const state=()=>JSON.parse(nt('status'));
const s=state();
if(!s.usb||!s.lan||s.waiting)throw Error('Start with --usb --lan <IP> and finish pending pairing first');
const port=new URL(s.url).port,local='http://localhost:'+port;
const list=()=>run('adb',['devices','-l']).split('\n').filter(l=>/\busb:/.test(l));
let rows=list();
if(!rows.length)console.log('Waiting for one USB phone…');
for(let i=0;!rows.length&&i<60;i++){await sleep(1000);rows=list()}
if(rows.length!==1||!/^\S+\s+device\s/.test(rows[0]))throw Error('Connect exactly one authorised USB phone');
const serial=rows[0].split(/\s/)[0];
const adb=(...args)=>run('adb',['-s',serial,...args]);
const binding='tcp:'+port;
const prev=adb('reverse','--list').split('\n').map(l=>l.trim().split(/\s+/)).find(a=>a[1]===binding);
if(prev&&prev[2]!==binding)throw Error('USB port in use');
if(!prev)adb('reverse','--no-rebind',binding,binding);
const debug=adb('forward','tcp:0','localabstract:chrome_devtools_remote');
if(!/^\d+$/.test(debug))throw Error('Chrome inspection unavailable');
async function view(origin){
 const pages=await (await fetch('http://127.0.0.1:'+debug+'/json/list',{signal:AbortSignal.timeout(2000)})).json();
 for(const p of pages.filter(t=>t.type==='page'&&t.url.startsWith(origin+'/')&&t.webSocketDebuggerUrl)){
  const sock=new WebSocket('ws://127.0.0.1:'+debug+new URL(p.webSocketDebuggerUrl).pathname);
  try{
   const info=await new Promise(resolve=>{
    const timer=setTimeout(()=>resolve(null),2000);timer.unref();
    const expression=`location.origin===${JSON.stringify(origin)} && !document.hidden && document.title==='NT9' ? {code:document.querySelector('#check')?.innerText?.trim(),online:document.querySelector('#app')?.classList.contains('live'),fresh:typeof offlineUI!=='undefined',cached:typeof offlineUI!=='undefined'&&offlineUI,pair:!!document.querySelector('#code'),ble:!!navigator.bluetooth}:null`;
    sock.onopen=()=>sock.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
    sock.onmessage=e=>{const m=JSON.parse(e.data);if(m.id===1)resolve(m.result?.result?.value)};
    sock.onerror=()=>resolve(null);
   });
   if(info)return info;
  }finally{sock.close()}
 }
}
function open(url){
 if(!/^https?:\/\/[a-z0-9.:]+\/(#p=[A-Z0-9]{8})?$/.test(url))throw Error('Invalid address');
 adb('shell','am','start','-W','-a','android.intent.action.VIEW','-d',"'"+url+"'",'-p','com.android.chrome');
}
async function setup(origin){
 open(origin+'/');
 let sent=false,confirmed=false;
 for(let n=0;n<32;n++){
  await sleep(400);
  const v=await view(origin).catch(()=>null);
  if(!v?.fresh)continue;
  if(v.online){
   if(!v.cached&&n<12)continue;
   console.log(origin,'online; cached:',v.cached,'Web Bluetooth API:',v.ble);return true;
  }
  if(v.pair&&!sent){
   const match=nt('pair').match(/#p=([A-Z0-9]{8})/);if(!match)break;
   sent=true;open(origin+'/#p='+match[1]);
  }
  if(sent&&!confirmed&&/^\d{6}$/.test(v.code)){
   const w=state().waiting;
   if(w?.name!=='Android · Chrome'||w.check!==v.code)throw Error('Pairing mismatch');
   nt('confirm-usb',v.code);confirmed=true;
  }
 }
 console.log(origin,'not connected; check Chrome and system prompts');return false;
}
try{
 if(!await setup(local))process.exitCode=1;
 else if(!await setup(s.url)) {open(local+'/');process.exitCode=1}
}finally{adb('forward','--remove','tcp:'+debug)}
