import {parseArgs} from 'node:util';
import readline from 'node:readline';
import path from 'node:path';
import {stateDir} from '../server/config.mjs';
import {startPortable} from '../server/portable.mjs';

const {values:{live,leo,port,lan}}=parseArgs({options:{lan:{type:'string'},leo:{type:'boolean'},live:{type:'boolean',default:false},port:{type:'string',default:'9909'}}});
if(!Number.isInteger(+port)||+port<1||+port>65535) throw Error('Invalid port');
const host=await startPortable({dir:path.join(leo?path.join(stateDir(),'leo'):stateDir(),live?'portable-live':'portable-dry'),port:+port,live,leo,lan,tlsDir:path.join(stateDir(),leo?"leo":"","tls")});
const {gw,devices}=host;
const pair=()=>console.log('Pair at http://localhost:'+gw.port+'/#p='+devices.newCode());
console.log(gw.config.hostName, gw.origins[0],'· p pair / y approve / n deny / r revoke all / q quit');
if(live) console.log('Remote input goes to the active window. Avoid sensitive windows. No password-field detection.');
gw.on('pair_wait',w=>console.log('Verify phone number before approving',w.check));
gw.on('online',()=>console.log('Connected'));
gw.on('offline',()=>console.log('Disconnected'));
gw.on('fault',e=>console.error(e.message));
if(!devices.list.length)pair();
const lines=readline.createInterface({input:process.stdin});
let stopping=false;
async function stop(){
 if(stopping)return;
 stopping=true;
 lines.close();
 await host.close();
}
for(const s of ['SIGINT','SIGTERM'])process.on(s,stop);
lines.on('close',stop);
lines.on('line',line=>{
 const k=line.trim().toLowerCase();
 if(k==='p')pair();
 if(k==='y'||k==='n')gw.confirm(k==='y');
 if(k==='r')gw.revoke('all');
 if(k==='q')stop();
});
