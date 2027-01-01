import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {X509Certificate} from 'node:crypto';

// Keep local endpoints and public trust anchors out of version control.
// No Wi-Fi configuration means no native network destinations.
export function prepareIOS(lan){
 const file=new URL('./wifi.local.json',import.meta.url);
 const config=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
 const lines=[];
 if(config)for(const id of [2,3,4]){
  const {host,ca}=config[id];
  if(!/^[A-Za-z0-9.-]+:[1-9][0-9]{0,4}$/.test(host)||
     new URL('https://'+host).host!==host||
     (id<4&&lan[id-2]!=='https://'+host))throw Error('Invalid Wi-Fi endpoint for slot '+id);
  const anchor=new X509Certificate(Buffer.from(ca,'base64'));
  if(!anchor.ca||anchor.raw.toString('base64')!==ca)throw Error('Expected a public CA for slot '+id);
  lines.push('        '+id+':("'+host+'","'+ca+'")');
 }
 const value=config?'[\n'+lines.join(',\n')+'\n    ]':'[:]';
 const src=readFileSync(new URL('./App.swift',import.meta.url),'utf8');
 const marker='[:] // LOCAL_ROUTES';
 if(!src.includes(marker))throw Error('Missing route table marker');
 writeFileSync(new URL('../build/ios/App.swift',import.meta.url),src.replace(marker,value));
 return config?'https://'+config[4].host:'https://nt9-intel.invalid:9912';
}
