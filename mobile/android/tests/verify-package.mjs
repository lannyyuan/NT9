// Run against the signed APK. Never print pairing origins, keys, or user data.
import {execFileSync} from 'node:child_process';
import {createHash,X509Certificate} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';

const [apk,res,prior]=process.argv.slice(2);
const extract=(path,source=apk)=>execFileSync('unzip',['-p',source,path],{maxBuffer:5e6});
const entries=execFileSync('unzip',['-Z1',apk],{encoding:'utf8'}).trim().split('\n');
// A runtime RECORD_AUDIO grant does not imply that WebView can open a mic.
const permissions=execFileSync('aapt2',['dump','permissions',apk],{encoding:'utf8'}).split('\n');
for(const permission of ['RECORD_AUDIO','MODIFY_AUDIO_SETTINGS']){
  assert.ok(permissions.includes("uses-permission: name='android.permission."+permission+"'"),
    'Android WebView microphone needs '+permission+' without an SDK cap');
}
console.log('PASS WebView microphone permissions');
const meta=execFileSync('aapt2',['dump','badging',apk],{encoding:'utf8'});
assert.match(meta,/package: name='app\.nt9\.remote' versionCode='26'/);
assert.match(meta,/application: label='NT9' icon='res\/mipmap[^']+ic_launcher\.xml'/);
const manifest=execFileSync('aapt2',['dump','xmltree','--file','AndroidManifest.xml',apk],{encoding:'utf8'});
assert.match(manifest,/android:roundIcon\(/);
for(const api of [26,33])for(const file of ['ic_launcher','ic_launcher_round']){
  const path='res/mipmap-anydpi-v'+api+'/'+file+'.xml';
  const xml=execFileSync('aapt2',['dump','xmltree','--file',path,apk],{encoding:'utf8'});
  for(const layer of ['adaptive-icon','background','foreground',...(api===33?['monochrome']:[])])
    assert.ok(xml.includes('E: '+layer),path+' missing '+layer);
}
for(const layer of ['nt9_keys','nt9_surface','nt9_mono','ic_launcher','ic_launcher_round']){
  const kind=layer.startsWith('nt9')?'drawable':'mipmap';
  const png=layer+'.png';
  const entry=entries.find(e=>e.startsWith('res/'+kind+'-xxxhdpi')&&e.endsWith('/'+png));
  assert.ok(entry&&extract(entry).equals(readFileSync(res+'/'+kind+'-xxxhdpi/'+png)),png+' differs from generated artwork');
}
const configUrl=new URL('../wifi.local.json',import.meta.url);
const config=existsSync(configUrl)?JSON.parse(readFileSync(configUrl,'utf8')):null;
const network=execFileSync('aapt2',['dump','xmltree','--file','res/xml/network.xml',apk],{encoding:'utf8'});
if(config){
  for(const [id,name] of [[2,'m4'],[3,'leo'],[4,'intel']]){
    const ca=extract('res/raw/nt9_'+name+'_ca.pem');
    assert.equal(new X509Certificate(ca).raw.toString('base64'),config[id].ca);
    assert.ok(network.includes(new URL('https://'+config[id].host).hostname));
  }
  assert.ok(network.includes('trust-anchors'));
  console.log('PASS host-local public CAs');
}else assert.ok(!network.includes('trust-anchors'));
const dex=extract('classes.dex');
for(const part of ['Main','Main$Radio','Dedicated','Dedicated$Hosts'])
  assert.ok(dex.includes('Lapp/nt9/remote/'+part+';'),part+' is missing');
const digest=bytes=>createHash('sha256').update(bytes).digest('base64');
const profiles=['mac-M4','Leo','mac-M4','Leo','Mac-Intel','Mac-Intel'];
const assets=entries.filter(e=>e.startsWith('assets/'));
assert.equal(assets.length,12);
for(const [slot,name] of profiles.entries()){
  const read=ext=>{
    const path='assets/'+slot+'.'+ext;
    const data=extract(path);
    assert.ok(data.equals(readFileSync(path)),path+' differs from the current mobile bundle');
    if(slot<6&&ext==='url'&&prior&&existsSync(prior))assert.ok(data.equals(extract(path,prior)),path+' pairing origin changed');
    return data.toString('utf8');
  };
  const html=read('html'),origin=new URL(read('url'));
  assert.equal(origin.protocol,slot<2||slot===5?'http:':'https:');
  if([0,1,5].includes(slot))assert.ok(html.includes('usbEnroll:1')&&html.includes('pair.code'),'USB enrollment missing');
  if(prior&&existsSync(prior)&&slot!==1&&slot!==3)
    assert.ok(extract('assets/'+slot+'.html').equals(extract('assets/'+slot+'.html',prior)),'non-Leo page changed');
  if(config&&(slot===2||slot===3))assert.equal(origin.origin,'https://'+config[slot].host);
  if(slot===5){
    assert.equal(origin.origin,'http://localhost:9912');
    assert.ok(html.includes('wss://'+(config?config[4].host:'nt9-intel.invalid:9912'))&&html.includes('intel-v1'));
  }
  if(slot<2)assert.ok(origin.hostname==='localhost'&&Number(origin.port)===9910+slot);
  assert.ok(html.includes('name="nt9-host" content="'+name+'"'));
  for(const module of ['function m2(','window.nativeActive=','function nativeEnrollment(','const nt9Setup=',
      'function modeButton(','function switchMic(','function syncMicSwitch(','AudioEncoder.isConfigSupported',
      'window.nt9RequestMic=','micSession','nt9-device-language','nt9-device-theme','audio-mtu']){
    assert.ok(html.includes(module),'slot '+slot+' missing '+module);
  }
  for(const tag of ['script','style']){
    const block=html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    assert.ok(html.includes(tag+"-src 'sha256-"+digest(block)+"'"),'invalid '+tag+' CSP in slot '+slot);
  }
}
console.log('PASS Android identity, launcher, adaptive & themed artwork, DEX, 6 profiles, 12 assets, shared controls and CSP');
if(prior&&existsSync(prior)) console.log('PASS Android pairing origins match previous APK');
