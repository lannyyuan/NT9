import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export function configureLeoUsb(gw){
 const serial=process.env.NT9_SERIAL;
 const port=Number(process.env.NT9_USB_FORWARD_PORT);
 if(!serial||!Number.isInteger(port)||gw.usbOrigin!=='http://localhost:'+port)return;
 const opts={timeout:1600,maxBuffer:16384};
 gw.usbEnrollment='leo-v1';
 gw.usbPresent=async()=>{
  try{
   const {stdout}=await exec('adb',['-s',serial,'reverse','--list'],opts);
   return stdout.trim().split('\n').some(line=>{
    const [transport,local,remote]=line.trim().split(/\s+/);
    return /^usb/i.test(transport)&&local==='tcp:'+port&&remote==='tcp:'+gw.port;
   });
  }catch{return false}
 };
 gw.on('online',()=>console.log('NT9 link ready',gw.active?.origin===gw.usbOrigin?'usb':gw.active?.ws?.transport==='ble'?'ble':'lan'));
 gw.on('pair_wait',()=>console.log('NT9 confirm pending',gw.waiting?.usb?'usb':'standard'));
 // USB provides a public Bluetooth routing hint only. Every transport still authenticates.
 exec('bluetoothctl',['show'],opts).then(({stdout})=>{
  const addr=stdout.match(/Controller ((?:[0-9A-F]{2}:){5}[0-9A-F]{2}) \(public\)/i);
  if(addr)gw.usbPeer=addr[1].toUpperCase();
 }).catch(()=>{});
}
