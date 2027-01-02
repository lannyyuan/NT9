import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {X509Certificate} from 'node:crypto';
import {join} from 'node:path';

// The release builder passes a fresh resource directory for each APK.
export function prepareAndroid(lan,dir){
 const file=new URL('./wifi.local.json',import.meta.url);
 if(!existsSync(file))return 'https://nt9-intel.invalid:9912';
 const config=JSON.parse(readFileSync(file,'utf8'));
 const domains=[],seen=new Set();
 for(const [id,name] of [[3,'leo'],[4,'intel'],[2,'m4']]){
  const {host,ca}=config[id];
  const origin=new URL('https://'+host);
  if(!/^[A-Za-z0-9.-]+:[1-9][0-9]{0,4}$/.test(host)||origin.host!==host||
     (id<4&&lan[id-2]!==origin.origin)||seen.has(origin.hostname))throw Error('Invalid Wi-Fi endpoint for slot '+id);
  seen.add(origin.hostname);
  const anchor=new X509Certificate(Buffer.from(ca,'base64'));
  if(!anchor.ca||anchor.raw.toString('base64')!==ca)throw Error('Expected public CA for slot '+id);
  if(dir){
   mkdirSync(join(dir,'raw'),{recursive:true});
   writeFileSync(join(dir,'raw','nt9_'+name+'_ca.pem'),anchor.toString().trimEnd()+'\n');
  }
  domains.push(' <domain-config cleartextTrafficPermitted="false">\n'+
   '  <domain includeSubdomains="false">'+origin.hostname+'</domain>\n'+
   '  <trust-anchors><certificates src="@raw/nt9_'+name+'_ca"/></trust-anchors>\n </domain-config>');
 }
 if(dir){
  const xml=readFileSync(new URL('./res/xml/network.xml',import.meta.url),'utf8');
  writeFileSync(join(dir,'xml/network.xml'),xml.replace('</network-security-config>',domains.join('\n')+'\n</network-security-config>'));
 }
 return 'https://'+config[4].host;
}
