// The client selects a numbered preset. File, field and actual keys belong to this Host.
import fs from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {hostFile,parseKeys} from './host-keys.mjs';

const presets=['rightalt','leftalt','rightctrl'];
const reject=reason=>({status:'rejected',reason});
export function settingsRequest(m){
 return m.action==='settings.read' && Object.keys(m).sort().join()==='action,id,t,type,v' ||
   m.action==='settings.hold' && Object.keys(m).sort().join()==='action,id,preset,revision,t,type,v' &&
   Number.isInteger(m.preset)&&m.preset>=0&&m.preset<presets.length&&typeof m.revision==='string'&&/^[a-f0-9]{32}$/.test(m.revision);
}
export function settings(actions,m,file=hostFile()){
 if(!settingsRequest(m))return reject('unavailable');
 const leo=!!actions.leo,mac=!!actions.dictationKeys && actions.config?.dictate?.mode==='dual';
 const read=m.action==='settings.read';
 const result=(key='',revision='')=>({status:'confirmed',detail:{key,revision}});
 if(!leo&&!mac)return read?result():reject('unavailable');
 const field=leo?'hotkey':'holdHotkey',platform=leo?'leo':'mac';
 const revision=s=>createHash('sha256').update(s).digest('hex').slice(0,32);
 try{
  const st=fs.lstatSync(file);
  if(!st.isFile()||st.nlink!==1||st.size>4096||st.uid!==process.getuid())throw Error();
  const text=fs.readFileSync(file,'utf8'),keys=parseKeys(text,platform);
  if(read)return result(keys[field],revision(text));
  if(revision(text)!==m.revision)return reject('workspace_conflict');
  const target=presets[m.preset];
  let inside=false;
  const next=text.split('\n').map(line=>{
   if(/^\S/.test(line)&&!line.startsWith('#'))inside=line.replace(/\s+#.*$/,'').trimEnd()==='dictate:';
   return inside?line.replace(new RegExp('^(  '+field+': +["\x27]?)[a-zA-Z0-9+]+'),'$1'+target):line;
  }).join('\n');
  if(parseKeys(next,platform)[field]!==target||Buffer.byteLength(next)>4096)return reject('unavailable');
  const temp=file+'.'+randomUUID()+'.tmp';
  try{
   fs.writeFileSync(temp,next,{flag:'wx',mode:st.mode&0o600});
   if(fs.lstatSync(file).ino!==st.ino||fs.readFileSync(file,'utf8')!==text)return reject('workspace_conflict');
   fs.renameSync(temp,file);
  }finally{fs.rmSync(temp,{force:true})}
  return result(target,revision(next));
 }catch{return read?result():reject('unavailable')}
}
