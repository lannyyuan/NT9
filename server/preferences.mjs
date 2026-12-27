import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';

// Only IDs from this list cross the wire. Custom text stays on the Mac.
const catalog=[
 [1,'safari','com.apple.Safari'],[1,'chrome','com.google.Chrome'],[1,'firefox','org.mozilla.firefox'],
 [1,'edge','com.microsoft.edgemac'],[4,'sublime','com.sublimetext.4'],[4,'textedit','com.apple.TextEdit']
];
const phraseSlots=[5,6,7,8,10,11];
export const prefActions=['prefs.list','prefs.bind','prefs.edit'];
export function validPref(m,keys){
 if(m.action==='prefs.list')return !keys;
 if(m.action==='prefs.edit')return keys==='lang,slot'&&phraseSlots.includes(m.slot)&&['zh','en'].includes(m.lang);
 return m.action==='prefs.bind'&&keys==='choice,slot'&&[1,4].includes(m.slot)&&
   (m.choice==='default'||catalog.some(([s,k])=>s===m.slot&&k===m.choice));
}
const reject=reason=>({status:'rejected',reason});
const goodText=x=>typeof x==='string'&&x.length<=80&&x.trim()&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(x);
function askMac(value,lang,slot){
 const zh=lang==='zh';
 const script='on run argv\nset v to display dialog (item 1 of argv) default answer (item 2 of argv) with title "NT9" buttons {item 3 of argv, item 4 of argv} default button 2 cancel button 1 giving up after 45\nif gave up of v then error number -128\nreturn text returned of v\nend run';
 const prompt=zh?'常用语 · '+slot+'（中文）\n修改输入内容，留空恢复默认。不会发送。':'Phrase '+slot+' (English)\nEdit inserted text. Blank restores default. No message is sent.';
 return new Promise(resolve=>execFile('/usr/bin/osascript',['-e',script,prompt,value,zh?'取消':'Cancel',zh?'保存':'Save'],{timeout:50000},(err,stdout)=>resolve(err||!stdout?null:stdout.replace(/\n$/,''))));
}
export class Preferences{
 constructor(dir,ask=askMac){
  this.file=dir&&path.join(dir,'panel-settings.json');
  this.ask=ask;
  this.data={};
  if(this.file&&fs.existsSync(this.file))this.data=JSON.parse(fs.readFileSync(this.file,'utf8'));
 }
 save(k,v){
  const next={...this.data};
  if(v)next[k]=v;else delete next[k];
  if(this.file){
   const tmp=this.file+'.'+process.pid+'.tmp';
   fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});
   fs.renameSync(tmp,this.file);
  }
  this.data=next;
 }
 app(a){
  const found=catalog.find(([s,k])=>s===a?.slot&&k===this.data['app'+s]);
  return found?{...a,bundleIds:[found[2]]}:a;
 }
 text(slot,lang,fallback){
  const value=this.data[lang+slot];
  return goodText(value)?value:fallback;
 }
 info(){
  return {apps:[this.data.app1||'default',this.data.app4||'default'],custom:Object.keys(this.data).filter(k=>/^(zh|en)\d+$/.test(k))};
 }
 async run(m,h,base,alive){
  if(m.action==='prefs.list'||m.action==='prefs.bind'){
   const items=(await h.call('resolve',{items:catalog.map(x=>[x[2]])})).detail?.items||[];
   const installed=catalog.filter((x,i)=>items[i]).map(x=>x[1]);
   if(m.action==='prefs.bind'){
    if(m.choice!=='default'&&!installed.includes(m.choice))return reject('not_installed');
    if(!alive())return reject('offline');
    this.save('app'+m.slot,m.choice==='default'?null:m.choice);
   }
   return {status:'confirmed',detail:{prefs:this.info(),installed}};
  }
  if(!base||this.editing||!this.file)return reject('unavailable');
  this.editing=true;
  try{
   const guard=await h.call('guard');if(guard.status!=='ok'||!alive())return reject(guard.reason||'offline');
   const value=await this.ask(this.text(m.slot,m.lang,base),m.lang,base);
   if(value===null||!alive())return reject('cancelled');
   if(value!==''&&!goodText(value))return reject('invalid_phrase');
   this.save(m.lang+m.slot,value===base?'':value);
   return {status:'confirmed',detail:{prefs:this.info()}};
  }finally{this.editing=false}
 }
}

