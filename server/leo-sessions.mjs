import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const uuid=/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const roots=['.claude/projects/*/*.jsonl','.codex/sessions/*/*/*/*.jsonl','.pi/agent/sessions/**/*.jsonl','.dsh/sessions/*/*/session.v4.jsonl.zstd'];
// Resolve only local session metadata. No paths, commands or IDs come from the phone.
async function header(file,i){
 let data;
 if(i===3){
   const {stdout}=await exec('/usr/bin/zstdcat',[file],{timeout:1500,maxBuffer:16*1024*1024});
   data=stdout;
 }else{
   const f=await fs.promises.open(file,'r');
   try{const b=Buffer.alloc(262144);const {bytesRead}=await f.read(b);data=b.toString('utf8',0,bytesRead)}
   finally{await f.close()}
 }
 for(const line of data.split('\n',64)){
   const x=JSON.parse(line),y=i===1?x.payload:x;
   if(y?.cwd)return {cwd:y.cwd,id:i===0?y.sessionId:y.id};
 }
}
export async function discover(apps,project=process.env.NT9_PROJECT,all=false){
 const root=fs.realpathSync(path.join(os.homedir(),'work'));
 const selected=project&&fs.realpathSync(project);
 const result=[];
 for(const [i,app] of apps.entries()){
   const files=fs.globSync(roots[i],{cwd:os.homedir()}).map(f=>path.join(os.homedir(),f))
     .map(file=>({file,time:fs.statSync(file,{throwIfNoEntry:false})?.mtimeMs||0})).sort((a,b)=>b.time-a.time);
   let count=0;for(const {file,time} of files){
     try{
       const id=(i===3?path.basename(path.dirname(file)):path.basename(file,'.jsonl')).match(uuid)?.[0];
       if(!id||fs.realpathSync(file)!==file)continue;
       const meta=await header(file,i);
       if(meta?.id!==id)continue;
       const cwd=fs.realpathSync(meta.cwd);
       if((selected&&cwd!==selected)||(cwd!==root&&!cwd.startsWith(root+path.sep)))continue;
       const args=[['--resume',id],['-s','resume',id],['--session',file],['--resume',id]][i];
       result.push({...app,bin:i===1?path.join(os.homedir(),'.local/bin/cx'):app.bin,slot:i+5,cwd,args,file,modified:time,session:id,instance:'nt9-resume-'+id});
       if(!all||++count>=12)break;
     }catch{/* Skip an incomplete rollout or removed project. */}
   }
 }
 return result;
}
