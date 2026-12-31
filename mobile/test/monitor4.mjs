// Optional Mac-only observation. No ADB, service startup or control actions.
// Run from project root with: node mobile/test/monitor4.mjs
import net from 'node:net';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';

const path=fileURLToPath(new URL('../../.nt9/control.sock',import.meta.url));
export function transport(raw){
 try{
  const {transport:t}=JSON.parse(raw);
  return t===null?'offline':['loopback','ble','lan'].includes(t)?t:'unknown';
 }catch{return 'unknown'}
}
function sample(){
 return new Promise(resolve=>{
  const socket=net.createConnection(path);
  let data='';
  function finish(value){socket.destroy();resolve(value)}
  socket.setTimeout(1500,()=>finish('unavailable'));
  socket.on('error',()=>finish('unavailable'));
  socket.on('connect',()=>socket.end('{"cmd":"status"}\n'));
  socket.setEncoding('utf8').on('data',chunk=>{
   data+=chunk;
   if(data.length>65536)finish('unknown');
  }).on('end',()=>finish(transport(data)));
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const until=Date.now()+8*3600_000,counts={};
 let last;
 while(Date.now()<until){
  const state=await sample();
  counts[state]=(counts[state]||0)+1;
  if(last!==state)console.log(new Date().toISOString(),state);
  last=state;
  await sleep(Math.min(2000,Math.max(0,until-Date.now())));
 }
 console.log(new Date().toISOString(),JSON.stringify(counts));
}
