// Shared file contract v1. Integer tag keys, quoted UTF-8 names, no executable fields.
// Only accept the format we can safely round-trip. Never rewrite unknown YAML.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

export const workspaceFile=()=>path.join(process.env.XDG_CONFIG_HOME||path.join(os.homedir(),'.config'),'ana','workspaces.yaml');
const valid=names=>Array.isArray(names)&&names.length===9&&names.every(n=>
  typeof n==='string'&&n.length<=32&&n.trim()===n&&n.isWellFormed()&&!/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(n));
const encode=names=>'version: 1\nworkspaces:\n'+names.map((n,i)=>'  '+(i+1)+': '+JSON.stringify(n)+'\n').join('');
const rev=text=>createHash('sha256').update(text).digest('hex');
export function readNames(file=workspaceFile()){
 try{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>4096)throw Error();
  const text=fs.readFileSync(file,'utf8'),lines=text.trimEnd().split(/\r?\n/);
  if(lines.length!==11||lines.shift()!=='version: 1'||lines.shift()!=='workspaces:')throw Error();
  const names=lines.map((line,i)=>{
    const prefix='  '+(i+1)+': ';
    if(!line.startsWith(prefix))throw Error();
    return JSON.parse(line.slice(prefix.length));
  });
  if(!valid(names))throw Error();
  return {names,revision:rev(text)};
 }catch(e){return e.code==='ENOENT'?{names:Array(9).fill(''),revision:'new'}:{error:'invalid'}}
}
export function saveNames(m,file=workspaceFile()){
 const reject=reason=>({status:'rejected',reason});
 if(!valid(m.names))return reject('bad_request');
 const before=readNames(file);
 if(before.error||before.revision!==m.revision)return reject('workspace_conflict');
 const tmp=file+'.'+randomUUID();
 try{
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  fs.writeFileSync(tmp,encode(m.names),{flag:'wx',mode:0o600});
  fs.renameSync(tmp,file);
  return {status:'confirmed',detail:{layout:readNames(file)}};
 }catch{return reject('workspace_io')}
 finally{try{fs.unlinkSync(tmp)}catch{}}
}
