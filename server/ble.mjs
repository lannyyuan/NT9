import { EventEmitter } from 'node:events';
import { spawn,execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { MAC_RUNTIME, ROOT } from './config.mjs';

export function attachBLE(gw,child,log){
 const bridge={status:'starting',stop(){link?.close();child.kill()}};
 let link;
 const write=line=>{if(child.stdin.writable)child.stdin.write(line+'\n')};
 child.stdin.on('error',()=>link?.close());
 child.on('error',()=>{bridge.status='unavailable';link?.close()});
 child.on('exit',()=>{bridge.status='stopped';link?.close();log('BLE stopped')});
 readline.createInterface({input:child.stdout}).on('line',line=>{
  const [event,id,b64]=line.split(' ');
  if(event==='state'){bridge.status=id;log('BLE '+id);return}
  if(event==='up'){
   link?.close();
   const w=link=new EventEmitter();
   Object.assign(w,{id,readyState:1,transport:'ble',blePayload:Number(b64)||20,send:s=>write(id+' '+Buffer.from(s).toString('base64')),
    close(){if(w.readyState===1){w.readyState=3;write(id+' close');w.emit('close')}},terminate(){w.close()}});
   gw.open(w,'nt9:ble:v1');
  }else if(link?.id===id && link.readyState===1){
   if(event==='down')link.close();
   if(event==='rx'&&b64){const b=Buffer.from(b64,'base64');if(b.length>2048)link.close();else link.emit('message',b,false)}
  }
 });
 return bridge;
}
function buildBLE(dir){
 if(MAC_RUNTIME)return path.join(MAC_RUNTIME,'NT9Bluetooth.app');
 const src=path.join(ROOT,'native','nt9-ble.swift'),plist=path.join(ROOT,'native','ble.plist');
 const hash=crypto.createHash('sha256').update(fs.readFileSync(src)).update(fs.readFileSync(plist)).digest('hex').slice(0,12);
 const bin=path.join(dir,'bin','nt9-ble-'+hash);
 if(!fs.existsSync(bin))execFileSync('/usr/bin/swiftc',['-swift-version','5','-module-cache-path',path.join(dir,'mc'),src,'-Xlinker','-sectcreate','-Xlinker','__TEXT','-Xlinker','__info_plist','-Xlinker',plist,'-o',bin]);
 const app=path.join(dir,'bin','NT9Bluetooth.app');
 const contents=path.join(app,'Contents'),exe=path.join(contents,'MacOS','NT9Bluetooth');
 const info=path.join(ROOT,'native','ble-app.plist');
 const version=hash+crypto.createHash('sha256').update(fs.readFileSync(info)).digest('hex');
 const stamp=app+'.version';
 if(!fs.existsSync(exe)||!fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==version){
  fs.mkdirSync(path.dirname(exe),{recursive:true});
  fs.copyFileSync(bin,exe);
  fs.copyFileSync(info,path.join(contents,'Info.plist'));
  execFileSync('/usr/bin/codesign',['-fs','-',app]);
  fs.writeFileSync(stamp,version);
 }
 return app;
}
export function startBLE(gw,dir,log){
 try{
  const app=buildBLE(dir);
  return attachBLE(gw,spawn('/bin/bash',[path.join(ROOT,'native','launch-ble.sh'),app],{stdio:['pipe','pipe','ignore']}),log);
 }catch(e){log('BLE unavailable: '+e.message);return null}
}
