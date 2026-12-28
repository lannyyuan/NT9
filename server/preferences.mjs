import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {NATIVE,PHRASE_SLOTS,dialog,locale} from './locales.mjs';

// Only IDs from this list cross the wire. Custom text stays on the Mac.
const catalog=[
 [1,'safari','com.apple.Safari'],[1,'chrome','com.google.Chrome'],[1,'firefox','org.mozilla.firefox'],
 [1,'edge','com.microsoft.edgemac'],[4,'sublime','com.sublimetext.4'],[4,'textedit','com.apple.TextEdit']
];
export const shortcuts=new Map(Object.entries({
 copy:'cmd+c',paste:'cmd+v',cut:'cmd+x',undo:'cmd+z',redo:'cmd+shift+z',all:'cmd+a',save:'cmd+s',find:'cmd+f',newTab:'cmd+t',refresh:'cmd+r',prev:'cmd+[',next:'cmd+]',interrupt:'ctrl+c',tab:'tab',esc:'escape',space:'space',word:'alt+delete',line:'cmd+delete'
}));
export const launches=new Map([...catalog.map(([,k,id])=>[k,id]),['finder','com.apple.finder'],['terminal','com.apple.Terminal'],['codex','com.openai.codex'],['claude','com.anthropic.claudefordesktop']]);
export const prefActions=['prefs.tile','prefs.list','prefs.bind','prefs.edit','prefs.phraseLang'];
// Simplified Chinese keeps its first key, so edits made before there were more languages stay valid both ways.
const textKey=(lang,slot)=>(locale(lang)==='zh-CN'?'zh':lang)+slot;
const customKeys=new Set(Object.keys(NATIVE).flatMap(l=>PHRASE_SLOTS.map(s=>textKey(l,s))));
export function validPref(m,keys){
 if(m.action==='prefs.tile')return keys==='choice,slot,ui'&&Number.isInteger(m.slot)&&m.slot>=1&&m.slot<=9&&!!locale(m.ui)&&
  (m.choice==='empty'||m.choice==='phrase'||shortcuts.has(m.choice)||launches.has(m.choice));
 if(m.action==='prefs.list')return !keys;
 if(m.action==='prefs.phraseLang')return keys==='lang'&&!!locale(m.lang);
 if(m.action==='prefs.edit')return (keys==='lang,slot'||(keys==='lang,slot,ui'&&!!locale(m.ui)))&&PHRASE_SLOTS.includes(m.slot)&&!!locale(m.lang);
 return m.action==='prefs.bind'&&keys==='choice,slot'&&[1,4].includes(m.slot)&&
   (m.choice==='default'||catalog.some(([s,k])=>s===m.slot&&k===m.choice));
}
const reject=reason=>({status:'rejected',reason});
const goodText=x=>typeof x==='string'&&x.length<=80&&x.trim()&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(x);
function askMac(value,{prompt,cancel,save}){
 const script='on run argv\nset v to display dialog (item 1 of argv) default answer (item 2 of argv) with title "NT9" buttons {item 3 of argv, item 4 of argv} default button 2 cancel button 1 giving up after 45\nif gave up of v then error number -128\nreturn text returned of v\nend run';
 return new Promise(resolve=>execFile('/usr/bin/osascript',['-e',script,prompt,value,cancel,save],{timeout:50000},(err,stdout)=>resolve(err||!stdout?null:stdout.replace(/\n$/,''))));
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
  const value=this.data[textKey(lang,slot)];
  return goodText(value)?value:fallback;
 }
 tile(n){
  const entry=this.data['tile'+n];
  if(entry?.choice==='phrase'&&goodText(entry.text)&&goodText(entry.name))return entry;
  if(launches.has(entry?.choice)||shortcuts.has(entry?.choice))return entry;
  return null;
 }
 info(){
  return {tiles:Array.from({length:9},(_,i)=>{
   const item=this.tile(i+1);
   return item?.choice==='phrase'?{choice:'phrase',name:item.name}:item?{choice:item.choice}:null;
  }),phraseLang:locale(this.data.phraseLang)||'en',apps:[this.data.app1||'default',this.data.app4||'default'],custom:Object.keys(this.data).filter(k=>customKeys.has(k))};
 }
 async run(m,h,base,alive){
  if(m.action==='prefs.tile'){
   if(this.editing||!this.file)return reject('unavailable');
   const {slot,choice}=m;
   let entry=choice==='empty'?null:{choice};
   if(launches.has(choice)){
    const r=await h.call('resolve',{items:[[launches.get(choice)]]});
    if(!r.detail?.items?.[0])return reject('not_installed');
   }else if(choice==='phrase'){
    this.editing=true;
    try{
     const guard=await h.call('guard');if(guard.status!=='ok'||!alive())return reject(guard.reason||'offline');
     const old=this.tile(slot),ui=locale(m.ui),dlg=dialog(ui,ui,'#'+slot);
     const value=await this.ask(old?.text||'',dlg);
     if(value===null||!alive())return reject('cancelled');
     if(!goodText(value))return reject('invalid_phrase');
     const name=await this.ask(old?.name||'#'+slot,{...dlg,prompt:'Magic · #'+slot+'  —  '+(ui.startsWith('zh')?'按键名称（手机可见）':'Button label (visible on phone)')});
     if(name===null||!alive())return reject('cancelled');
     if(!goodText(name)||name.length>24)return reject('invalid_phrase');
     entry={choice,text:value,name};
    }finally{this.editing=false}
   }
   if(!alive())return reject('offline');
   this.save('tile'+slot,entry);
   return {status:'confirmed',detail:{prefs:this.info()}};
  }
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
  if(m.action==='prefs.phraseLang'){
   if(!alive())return reject('offline');
   this.save('phraseLang',locale(m.lang));
   return {status:'confirmed',detail:{prefs:this.info()}};
  }
  if(!base||this.editing||!this.file)return reject('unavailable');
  this.editing=true;
  try{
   const guard=await h.call('guard');if(guard.status!=='ok'||!alive())return reject(guard.reason||'offline');
   const value=await this.ask(this.text(m.slot,m.lang,base),dialog(locale(m.ui??m.lang),locale(m.lang),base));
   if(value===null||!alive())return reject('cancelled');
   if(value!==''&&!goodText(value))return reject('invalid_phrase');
   this.save(textKey(m.lang,m.slot),value===base?'':value);
   return {status:'confirmed',detail:{prefs:this.info()}};
  }finally{this.editing=false}
 }
}

