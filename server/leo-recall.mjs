// Linux adapter. Keep the same routing, recency, place identifiers and verification as Mac.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Recall} from './recall.mjs';
import {discover} from './leo-sessions.mjs';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
const exec=promisify(execFile);
const id=()=>randomBytes(6).toString('base64url');
const no=reason=>({status:'rejected',reason});
export class LeoRecall extends Recall {
 constructor(leo,dir){
  super({file:path.join(dir,'recall.json')});
  this.leo=leo;
  this.mac={show:(p,stage)=>this.activate(p.app,stage,false),open:(order,stage)=>this.openAgent(order,stage)};
  this.basics=leo.apps.slice(0,4);
  this.sessions=[];this.lastScan=0;
 }
 async catalog(){
  if(Date.now()-this.lastScan<3500)return this.sessions;
  if(!this.scanning)this.scanning=discover(this.basics,undefined,true).then(rows=>{
   this.sessions=rows;this.lastScan=Date.now();return rows
  }).finally(()=>this.scanning=null);
  return this.scanning
 }
 async look(epoch=this.epoch){
  const catalog=await this.catalog(),s=await this.leo.read();
  if(epoch!==this.epoch)return null;
  const prior=new Map(this.places.map(p=>[p.key,p]));
  const all=new Map(),live=[];
  for(const w of s.windows){
   if(w.class!=='St')continue;
   let a=catalog.find(a=>a.instance===w.instance);
   if(!a){
    const base=this.basics.find(b=>w.instance===b.instance||
     (w.instance.startsWith(b.instance+'-new-')&&/^[a-f0-9]{12}$/.test(w.instance.slice(b.instance.length+5))));
    a=base?{...base,instance:w.instance}:await external(w,this.basics);
    if(!a)continue;
   }
   live.push([a,w]);
  }
  if(epoch!==this.epoch)return null;
  let here=null;
  const add=(a,w)=>{
   const key=a.instance;
   if(all.has(key))return;
   const old=prior.get(key),focused=w&&s.focused===w.win;
   const p={id:old?.id||id(),key,cli:a.id,app:a,session:a.session||null,
    project:a.cwd?path.basename(a.cwd):a.name,live:!!w,owned:true,
    window:w?.win,desktop:w?1+Math.log2(w.tags&-w.tags):null,
    visited:old?.visited||a.modified||0};
   if(focused){here=p.id;if(this.here!==here)p.visited=Date.now()}
   all.set(key,p);
  };
  for(const [a,w] of live)add(a,w);
  for(const a of catalog)add(a,null);
  this.places=[...all.values()];this.here=here;
  const stamp=this.places.map(p=>[p.key,p.window,p.visited]).join('|');
  if(stamp!==this.stamp){this.stamp=stamp;this.save()}
  return {sig:String(s.focused),key:this.get(here)?.key||null};
 }
 async activate(a,stage,launch){
  if(!a||this.leo.dry)return no('unavailable');
  if(a.external){
   const w=(await this.leo.read()).windows.find(w=>w.win===a.external);
   if(!w||(await external(w,this.basics))?.pid!==a.pid)return no('target_changed');
  }
  return this.leo.run({action:'agent.select'},stage?.alive||(()=>true),a,launch)
 }
 async openAgent(order,stage){
  let a;
  if(order.do==='resume'){
   a=this.sessions.find(x=>x.id===order.cli&&x.session===order.session);
   if(!a||!fs.existsSync(a.file))return no('place_gone');
   if(sessionInUse(a))return no('session_busy');
  }else{
   const base=this.basics.find(x=>x.id===order.cli);
   if(!base?.bin)return no('cli_missing');
   a={...base,instance:base.instance+'-new-'+randomBytes(6).toString('hex')};
  }
  return this.activate(a,stage,true)
 }
 async state(){
  if(!this.busy)await this.look();
  return {leoRecall:this.view(),fresh:this.basics.map(a=>({cli:a.id,...(!a.bin?{reason:'cli_missing'}:{})}))}
 }
}
function sessionInUse(a){
 for(const pid of fs.readdirSync('/proc').filter(x=>/^\d+$/.test(x))){
  try{
   const args=fs.readFileSync('/proc/'+pid+'/cmdline','utf8').split('\0');
   if(args.includes(a.session)||args.includes(a.file))return true;
   if(fs.readdirSync('/proc/'+pid+'/fd').some(fd=>{
    try{return fs.readlinkSync('/proc/'+pid+'/fd/'+fd)===a.file}catch{return false}
   }))return true
  }catch{}
 }
 return false
}
// Direct NeoST terminals started outside NT9. Only follow descendants of a locally
// owned terminal and only offer focus; this path never starts an external command.
async function external(w,basics){
 if(!w.terminal||w.class!=='St'||!Number.isSafeInteger(w.win))return;
 try{
  const {stdout}=await exec('/usr/bin/xprop',['-id',String(w.win),'_NET_WM_PID'],{timeout:400});
  const pid=Number(stdout.match(/= (\d+)/)?.[1]);
  if(!pid||fs.statSync('/proc/'+pid).uid!==process.getuid())return;
  const stack=[pid],seen=new Set(),agents=[];
  while(stack.length&&seen.size<64){
   const n=stack.pop();if(seen.has(n))continue;seen.add(n);
   try{
    const dir='/proc/'+n;
    const cmd=fs.readFileSync(dir+'/comm','utf8').trim();
    const argv=fs.readFileSync(dir+'/cmdline','utf8').split('\0');
    const tag=cmd==='claude'?'claude':cmd==='codex'?'codex':
     (cmd==='pi'||cmd==='node'&&argv[1]?.includes('/pi-coding-agent/'))?'pi':
     (cmd==='dsh-tui'||cmd==='node'&&argv[1]?.includes('/dsh/'))?'dsh-tui':null;
    if(tag){
     const stat=fs.readFileSync(dir+'/stat','utf8').split(') ').pop().split(' ');
     if(stat[2]===stat[5])agents.push({...basics.find(x=>x.id===tag),external:w.win,pid:n,
       cwd:fs.readlinkSync(dir+'/cwd'),instance:'external-'+w.win+'-'+n});
    }
    const children=fs.readFileSync(dir+'/task/'+n+'/children','utf8');
    stack.push(...children.split(' ').map(Number).filter(Boolean));
   }catch{}
  }
  if(agents.length&&agents.every(a=>a.id===agents[0].id))return agents[0];
 }catch{}
}
