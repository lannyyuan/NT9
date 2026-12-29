import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
const run=promisify(execFile);
const adb=async(...args)=>(await run('adb',args,{timeout:2400,maxBuffer:65536})).stdout.trim();
// Android 13 Settings on MI 8. Never open an intent or click a permission.
export function isPairNotice(text,since){
 const time=Number(text.match(/mUpdateTimeMs=(\d+)/)?.[1]);
 return time>=since && /pkg=com\.android\.settings /.test(text)
  && text.includes('channel=bluetooth_notification_channel')
  && /android\.text=String \((?:点按即可与“NT9(?: Leo)?”配对。|Tap to pair with [“"]?NT9(?: Leo)?[”"]?\.?)\)/i.test(text);
}
export function enablePairHelp(gw,log,call=adb,pause=sleep){
 let running=false, last=0;
 gw.on('ble_setup',async ()=>{
  if(running||Date.now()-last<12000)return;
  running=true;last=Date.now();
  try{
   const rows=(await call('devices','-l')).split('\n').filter(l=>/^\S+\s+device\s+.*\busb:/.test(l));
   if(rows.length!==1)return;
   const serial=rows[0].split(/\s/)[0];
   const phone=(...args)=>call('-s',serial,...args);
   const bound=(await phone('reverse','--list')).split('\n').some(l=>l.trim().endsWith(' tcp:'+(gw.usb?.listening&&process.env.NT9_USB_FORWARD_PORT||gw.port)+' tcp:'+gw.port));
   if(!bound)return;
   const since=Number(await phone('shell','date +%s'))*1000-1000;
   if(!Number.isFinite(since)||since<=0)return;
   for(let i=0;i<12 && Date.now()-last<15000;i++){
    await pause(800);
    if(gw.active)return;
    const n=await phone('shell',"cmd notification get '0|com.android.settings|17301632|null|1000'");
    if(!isPairNotice(n,since))continue;
    const front=await phone('shell','dumpsys window | grep mCurrentFocus');
    if(!gw.active&&front.includes('com.android.chrome/')){
     await phone('shell','cmd statusbar expand-notifications');
     log('NT9 · 已请求展开手机配对通知，请核对两端数字');
    }
    return;
   }
  }catch{log('NT9 · 请手动下拉手机通知栏查看配对请求')}
  finally{running=false}
 });
}
