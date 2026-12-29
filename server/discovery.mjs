// One link-local query per picker refresh. Advertisements are hints, never credentials.
import dgram from 'node:dgram';
import os from 'node:os';
import {isIPv4} from 'node:net';
import {randomBytes} from 'node:crypto';
const group='239.255.99.19',port=49919;
const private4=ip=>isIPv4(ip)&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
export function lanInterface(ip){
 const nic=Object.values(os.networkInterfaces()).flat().find(x=>x.address===ip&&!x.internal);
 if(!nic||!private4(ip))throw Error('NT9 requires a private local IPv4 address');
 return nic;
}
export function peer(data,ip,nic,token){
 const mask=nic.netmask.split('.');
 if(!private4(ip)||!ip.split('.').every((v,i)=>(v&mask[i])===(nic.address.split('.')[i]&mask[i])))return;
 if(!token||data?.reply!==token||!Number.isInteger(data.port)||data.port<1||data.port>65535)return;
 if(typeof data.name!=='string'||!data.name.trim()||data.name.length>64||/[\p{C}]/u.test(data.name))return;
 return {name:data.name,origin:'https://'+ip+':'+data.port};
}
export function discovery(ip,httpsPort,name){
 const nic=lanInterface(ip),s=dgram.createSocket({type:'udp4',reuseAddr:true});
 let active=false,token='',pending,last=0;
 const found=new Map(),rates=new Map();
 s.on('error',e=>console.warn('NT9 discovery',e.code));
 s.bind(port,()=>{
  try{s.addMembership(group,ip);s.setMulticastInterface(ip);s.setMulticastTTL(1);active=true}
  catch(e){console.warn('NT9 multicast',e.code)}
 });
 s.unref();
 s.on('message',(buf,r)=>{
  if(!active||buf.length>512||r.port!==port||r.address===ip)return;
  let m;try{m=JSON.parse(buf)}catch{return}
  if(m?.nt9!==1)return;
  if(typeof m.query==='string'&&/^[a-f0-9]{24}$/.test(m.query)){
   if(!peer({reply:m.query,port:httpsPort,name},r.address,nic,m.query))return;
   const now=Date.now();
   if(now-(rates.get(r.address)||0)<300)return;
   if(rates.size>=64)rates.clear();
   rates.set(r.address,now);
   s.send(JSON.stringify({nt9:1,reply:m.query,port:httpsPort,name}),port,r.address);
  }else{
   const host=peer(m,r.address,nic,token);
   if(host&&found.size<16)found.set(host.origin,host);
  }
 });
 return {
  scan(){
   if(pending&&Date.now()-last<1200)return pending;
   found.clear();last=Date.now();token=randomBytes(12).toString('hex');
   const ask=()=>{if(active&&token)s.send(JSON.stringify({nt9:1,query:token}),port,group)};
   ask();setTimeout(ask,340);
   return pending=new Promise(resolve=>setTimeout(()=>{token='';resolve([...found.values()])},850));
  },
  close(){active=false;s.close()}
 };
}
