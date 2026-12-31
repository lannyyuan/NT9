// A deliberately small YAML subset for host-local shortcuts. Never accept keys from a phone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {MAC_RUNTIME,stateDir} from './config.mjs';
export const hostFile=()=>MAC_RUNTIME ? path.join(stateDir(),'host.yaml')
 : path.join(process.env.XDG_CONFIG_HOME||path.join(os.homedir(),'.config'),'ana','host.yaml');
export const pulses=new Map([['rightalt','t'],['leftalt','a'],['rightctrl','c'],['leftctrl','l'],
 ['rightmeta','m'],['leftmeta','w'],['rightalt+space','s'],['leftalt+space','b'],['rightctrl+space','r'],['leftctrl+space','p']]);
export function parseKeys(text,platform){
 const keys={};let found=false,inside=false;
 for(const raw of text.split(/\r?\n/)){
  const line=raw.replace(/(^|\s)#.*$/,'').trimEnd();
  if(!line)continue;
  if(/^\S/.test(line)){
   inside=line==='dictate:';
   if(inside&&found)throw Error('duplicate dictate');
   if(inside)found=true;
   continue;
  }
  if(!inside)continue;
  const m=/^  (hotkey|holdHotkey): +(["']?)([A-Za-z0-9+]+)\2$/.exec(line);
  if(!m||Object.hasOwn(keys,m[1]))throw Error('invalid or duplicate dictate field');
  keys[m[1]]=m[3].toLowerCase();
 }
 if(!found)throw Error('missing dictate section');
 if(platform==='leo'){
  if(!pulses.has(keys.hotkey)||keys.holdHotkey)throw Error('Typeless uses one supported hotkey');
 }else{
  if(!/^(rightalt\+space|(?:ctrl|alt|cmd|shift)\+space|f(?:[1-9]|1[0-9]|20))$/.test(keys.hotkey)
   ||!/^(?:right|left)(?:alt|ctrl|cmd)$/.test(keys.holdHotkey))throw Error('invalid Mac tap or hold key');
 }
 return keys;
}
// Read at gesture boundaries so editor renames work and idle hosts never poll.
export function hostKeys(platform,file=hostFile(),warn=console.warn){
 let last,reported=false;
 return base=>{
  try{
   if(!fs.existsSync(file)&&!last)return base;
   if(fs.statSync(file).size>4096)throw Error('file too large');
   last=parseKeys(fs.readFileSync(file,'utf8'),platform);reported=false;
  }catch(e){
   if(!reported)warn('NT9: '+file+' · '+e.message+' · keeping previous shortcuts');
   reported=true;
  }
  return {...base,...last};
 };
}
