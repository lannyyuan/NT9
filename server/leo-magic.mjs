import fs from 'node:fs';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {ROOT} from './config.mjs';
import {Preferences,shortcuts,launches} from './preferences.mjs';
import {PHRASE_SLOTS,phraseText} from './locales.mjs';
import {focusWindow} from './leo.mjs';
const exec=promisify(execFile);
const no=reason=>({status:'rejected',reason});
const keys={copy:[8,4],paste:[9,4],cut:[7,4],undo:[6,4],redo:[6,5],all:[0,4],save:[1,4],find:[3,4],newTab:[17,4],refresh:[15,4],prev:[123,8],next:[124,8],interrupt:[8,4],tab:[48],esc:[53],space:[49],word:[51,4],line:[32,4],back:[123,8],forward:[124,8],reload:[15,4],address:[37,4],closeTab:[13,4],prevTab:[48,5],nextTab:[48,4],hardReload:[15,5],newWindow:[45,4],restoreTab:[17,5],selectAll:[0,4],newline:[36,1]};
const apps={1:['Firefox','/usr/bin/firefox',w=>w.class==='firefox'],4:['Scratch',ROOT+'/bin/leo-editor',w=>w.instance==='nt9-editor']};
const nativeApps={firefox:1,textedit:4,terminal:'/opt/ana/bin/neo-st',finder:'/opt/ana/bin/neofm'};
const installed=new Set(Object.entries(nativeApps).filter(([,v])=>fs.existsSync(typeof v==='number'?apps[v][1]:v)).map(([k])=>launches.get(k)));
function pasteBuffer(text){
 return new Promise((resolve,reject)=>{
  const p=spawn('xclip',['-selection','clipboard','-in'],{stdio:['pipe','ignore','ignore']});
  p.stdin.on('error',reject);p.once('error',reject);p.once('exit',c=>c?reject(Error('clipboard')):resolve());p.stdin.end(text);
 });
}
export class Magic{
 constructor(leo,h,dir,config){
  this.leo=leo;this.h=h;
  this.prefs=new Preferences(dir,async(value,dlg)=>{
    try{const {stdout}=await exec(ROOT+'/bin/leo-dialog',[dlg.prompt,value],{timeout:45000});return stdout.trim()}catch{return null}
  });
  this.zh=Object.fromEntries(config.phrases.map(p=>[p.slot,p.text]));
  Object.assign(this.zh,{10:'收到',11:'修复并跑测试，报告结果。'});
 }
 info(){
  const magic=PHRASE_SLOTS.map(slot=>({slot,kind:'phrase',enabled:true,label:{en:phraseText('en',slot),zh:this.zh[slot]}}));
  for(const [id,[name]] of Object.entries(apps))magic.push({slot:+id,kind:'app',enabled:true,label:{en:name,zh:name}});
  return {magic,magicSubmit:true,prefs:this.prefs.info()};
 }
 async app(slot,alive){
  const [,exe,match]=apps[slot];
  const s=await this.leo.read();
  let w=s.windows.find(x=>match(x)&&x.visible)||s.windows.find(match);
  if(!alive())return no('offline');
  if(!w){
   const p=spawn(exe,[],{detached:true,stdio:'ignore'});p.on('error',()=>{});p.unref();
   for(let i=0;i<40&&!w&&alive();i++){await wait(80);w=(await this.leo.read()).windows.find(match)}
  }
  if(!w||!alive())return no('window_missing');
  if(!w.visible&&!await this.leo.switchTo(s,1+Math.log2(w.tags&-w.tags)))return no('no_space');
  if(!alive())return no('offline');
  await focusWindow(w.win);
  return (await this.leo.read()).focused===w.win?{status:'confirmed'}:no('window_unverified');
 }
 key([code,mods=0]){return this.h.call('inputKey',{code,mods})}
 async run(m,alive){
  const [group,op]=m.action.split('.');
  const lang=m.lang||this.prefs.info().phraseLang;
  const base=lang==='zh-CN'?this.zh[m.slot]:phraseText(lang,m.slot);
  if(group==='prefs'){
    return this.prefs.run(m,{call:async(cmd,args)=>cmd==='resolve'?
      {status:'ok',detail:{items:args.items.map(([id])=>installed.has(id))}}:{status:'ok'}},base,alive);
  }
  if(group==='magic'&&apps[m.slot])return this.app(m.slot,alive);
  const tile=group==='tile'?this.prefs.tile(m.slot):null;
  if(tile&&Object.hasOwn(nativeApps,tile.choice)&&alive()){
    const dest=nativeApps[tile.choice];
    if(typeof dest==='number')return this.app(dest,alive);
    if(!fs.existsSync(dest))return no('not_installed');
    return new Promise(resolve=>{
     const p=spawn(dest,[],{detached:true,stdio:'ignore'});
     p.on('error',()=>resolve(no('unavailable')));p.once('spawn',()=>{p.unref();resolve({status:'dispatched'})});
    });
  }
  const s=await this.leo.read(),w=s.windows.find(x=>x.focused);
  if(!w||!alive())return no('target_changed');
  if(['browser','editor'].includes(group)){
    if(!apps[group==='browser'?1:4][2](w))return no('target_changed');
    if(op==='copyURL'){await this.key(keys.address);await wait(80);if(!alive()||(await this.leo.read()).focused!==w.win)return no('target_changed');return this.key(keys.copy)}
    return keys[op]?this.key(keys[op]):no('unbound');
  }
  if(group==='tile'&&tile?.choice!=='phrase')return op==='tap'&&keys[tile?.choice]?this.key(keys[tile.choice]):no('unbound');
  const text=tile?.text||this.prefs.text(m.slot,lang,base);
  if(!text||!PHRASE_SLOTS.includes(m.slot)&&!tile)return no('unbound');
  const read=async()=> (await exec('xclip',['-selection','clipboard','-out'],{timeout:450,maxBuffer:1048576})).stdout;
  const old=await read().catch(()=>null);
  await pasteBuffer(text);
  try{
    if(!alive()||(await this.leo.read()).focused!==w.win)return no('target_changed');
    const result=await this.key([9,w.terminal?5:4]);
    await wait(180);
    if(result.status!=='dispatched'||op!=='submit')return result;
    if(!alive()||(await this.leo.read()).focused!==w.win)return no('target_changed');
    return this.key([36]);
  }finally{if((await read().catch(()=>null))===text)await pasteBuffer(old??'')}
 }
}
