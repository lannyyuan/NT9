import {execFile} from 'node:child_process';
import {promisify} from 'node:util';


const adb='/opt/homebrew/bin/adb';
const exec=promisify(execFile);
export function m4USB(gw,log){
 const id=process.env.NT9_M4_MI8;
 if(!id||!/^[a-zA-Z0-9]+$/.test(id)||gw.port!==9910)return;
 const run=async(...args)=>(await exec(adb,['-s',id,...args],{timeout:2600,maxBuffer:65536})).stdout;
 const link='tcp:'+gw.port;
 const mapped=async()=> (await run('reverse','--list')).trim().split('\n').some(row=>{
   const [type,local,remote]=row.trim().split(/\s+/);
   return /^usb/i.test(type)&&local===link&&remote===link;
 });
 const query=async()=>{try{return await mapped()}catch{return false}};
 gw.usbEnrollment='m4-v1';
 gw.usbPresent=query;
 gw.usbOrigin='http://localhost:9910';
 let dialog;
 gw.on('pair_wait',async()=>{
   const w=gw.waiting;
   if(!w?.usb||!/^\d{6}$/.test(w.check))return;
   log('NT9 confirm pending usb');
   const script='set resultInfo to display dialog "小米 8 · USB 首次连接\\n\\n请核对手机上的数字    '+w.check+'\\n\\n一致时允许此手机连接 Mac M4。" with title "NT9 · Mac M4" buttons {"取消", "一致，允许连接"} default button "取消" cancel button "取消" giving up after 56\nif (gave up of resultInfo) is false then return button returned of resultInfo\n';
   let approve=false;
   try{
     const task=exec('/usr/bin/osascript',['-'],{timeout:58000});
     dialog=task.child;dialog.stdin.on('error',()=>{});dialog.stdin.end(script);
     approve=(await task).stdout.trim()==='一致，允许连接'&&await query();
   }catch{}
   if(gw.waiting===w)gw.confirm(approve,w);
 });
 gw.on('pair_gone',()=>{if(dialog?.exitCode===null)dialog.kill()});
 gw.on('online',()=>log('NT9 link ready '+(gw.active?.origin===gw.usbOrigin?'usb':gw.active?.ws?.transport==='ble'?'ble':'lan')));
 gw.on('offline',()=>log('NT9 link offline'));
 return ()=>{if(dialog?.exitCode===null)dialog.kill()};
}
