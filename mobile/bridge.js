// Only the bundled R6 script runs. Native handles radio operations and selects
// a packaged document by index. No URL, script or private key crosses this API.
const profile=nativeConfig.hosts.find(h=>h.lan===wifiURL);
const android=nativeConfig.platform==='android';
const nativeManual=android&&!localHost&&!profile?.bleOnly;
if(android)window.nt9FallbackSlot=Number(document.querySelector('meta[name="nt9-fallback"]')?.content||0);
const nativePeers=()=>nativeConfig.hosts.filter(h=>h.lan!==wifiURL).map(h=>({origin:h.lan,name:h.name}));
function postNative(op,value=''){
 const msg=JSON.stringify([op,value,String(generation)]);
 if(window.NT9)window.NT9.post(msg);
 else window.webkit?.messageHandlers?.nt9?.postMessage(msg);
}
function nativeHost(origin,via){
 const {hosts,platform}=nativeConfig;
 const i=hosts.findIndex(h=>origin===h.lan||origin==='http://localhost:'+h.port);
 if(i<0||paused||leaving)return;
 leaving=true;
 ++bleAttempt;clearTimeout(usbCheck);clearTimeout(routeTimer);detach();
 const wifi=platform==='ios'||hosts[i].bleOnly||(origin===wifiURL&&via==='select');
 postNative('host',String(i+(wifi?2:0)));
}
let radio=null,awaiting=null,leaving=false;
function radioCall(op,data){
 return new Promise((resolve,reject)=>{
  if(awaiting)return reject(Error('busy'));
  const tag=generation;
  const timeout=setTimeout(()=>{
   if(tag!==generation||!radio)return;
   postNative('close');
   window.radioEvent('lost','',tag);
  },op==='connect'?(data?12000:35000):op==='notify'?(nativeConfig.platform==='ios'?35000:25000):5500);
  awaiting={resolve,reject,timeout};postNative(op,data);
 });
}
window.radioEvent=(kind,data,token=generation)=>{
 if(Number(token)!==generation||paused||leaving||!radio)return;
 if(kind==='audio-mtu'){
  const mtu=Number(data);
  radio.audioMtu=Number.isInteger(mtu)&&mtu>=141&&mtu<=244?mtu:0;
  return;
 }
 if(kind==='data'){
  if(!radio)return;
  radio.value=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  radio.dispatchEvent(new Event('characteristicvaluechanged'));return;
 }
 if(kind!=='ok'&&kind!=='lost')return;
 const p=awaiting;awaiting=null;clearTimeout(p?.timeout);
 if(kind==='lost'){
  const d=radio;radio=null;++generation;p?.reject(Error('disconnected'));
  d?.dispatchEvent(new Event('gattserverdisconnected'));
 }else p?.resolve(data);
};
function peer(id){
 const d=new EventTarget();
 d.id=id;d.name=expectedBT;
 d.gatt={
  async connect(){
   ++generation;radio=d;
   d.id=await radioCall('connect',d.id);
   return d.gatt;
  },
  disconnect(){
   if(radio!==d)return;
   radio=null;clearTimeout(awaiting?.timeout);awaiting?.reject(Error('closed'));awaiting=null;postNative('close');++generation;
  },
  async getPrimaryService(){return {getCharacteristic:async()=>d}}
 };
 d.startNotifications=()=>radio===d?radioCall('notify'):Promise.reject(Error('closed'));
 d.writeValueWithResponse=async bytes=>{
  if(radio!==d)throw Error('closed');
  for(let i=0;i<bytes.length;){
   if(radio!==d)throw Error('closed');
   const chunk=bytes.slice(i,i+d.mtu);
   const limit=Number(await radioCall('write',b64(chunk)));
   d.mtu=Number.isInteger(limit)&&limit>=20?Math.min(limit,244):20;
   i+=chunk.length;
  }
 };
 d.writeAudio=bytes=>{
  if(radio!==d||!d.audioMtu||bytes.length>d.audioMtu)throw Error('audio-limit');
  return radioCall('audio',b64(bytes));
 };
 d.mtu=20;
 return d;
}
Object.defineProperty(navigator,'bluetooth',{value:{
 requestDevice:async()=>peer(''),
 getDevices:async()=>store.get('blePeer')?[peer(store.get('blePeer'))]:[]
}});
if(!android||profile?.bleOnly){
 const choicesR6=choices;
 choices=()=>choicesR6().replace(/<button data-path="usb"[^>]*>.*?<\/button>/,'');
}
window.nativeKey=(i,down)=>{
 if(i<0){cancelAll();return}
 if(paused)return;
 const el=document.querySelector('[data-key="'+i+'"]');
 if(!el||!sheet.hidden||document.hidden||!live){if(!down&&press?.id===-1-i)cancelAll();return}
 const r=el.getBoundingClientRect();
 const e={pointerId:-1-i,clientX:r.x+r.width/2,clientY:r.y+r.height/2,timeStamp:performance.now()};
 if(down){if(!press)keyDown(i,el,e)}
 else if(press?.id===e.pointerId){
  // R6 touch taps latch dictation. A hardware hold ends on key-up.
  if(press.r6)cancelAll();
  else release(e);
 }
};

// App-wide preference comes from the container, independent of host origin.
let dedicated=true,foreground=true,paused=false,generation=0,micRequest=null;
if(android){
 const request=(button,submit)=>{
  if(micRequest||!live||!button.isConnected)return;
  micRequest={button,submit,link:ws};
  postNative('micPermission');
 };
 window.nativeMicPermission=granted=>{
  const pending=micRequest;micRequest=null;
  if(!pending||!foreground||paused||leaving||!live||pending.link!==ws||!pending.button.isConnected)return;
  if(granted)pending.submit();
  else micNote(t('mic.failed'));
 };
 // The native permission sheet must complete before switching the host to loopback.
 window.nt9RequestMic=button=>request(button,()=>send0({type:'mic',op:'probe',conn}));
}
function modeButton(){
 const b=$('#dedicated');
 if(!b)return;
 const label=['Dedicated mode','专用模式','專用模式','専用モード','전용 모드','Mode dédié','Dedizierter Modus','Modo dedicado','Modo dedicado','Modalità dedicata','Специальный режим'][LANGS.indexOf(lang)];
 b.textContent=label+' · '+(dedicated?'✓':'—');
 b.setAttribute('aria-pressed',String(dedicated));
 b.classList.toggle('on',dedicated);
 b.onclick=()=>{dedicated=!dedicated;modeButton();postNative('dedicated',dedicated?'1':'0')};
}
window.nativeMode=on=>{dedicated=on;modeButton()};
function lifecycle(){
 const iOS=nativeConfig.platform==='ios';
 // System confirmation and permission sheets can briefly hide WebKit.
 // Swift signals actual backgrounding separately.
 const stop=!foreground||(!iOS&&!micRequest&&document.hidden);
 if(iOS&&foreground&&document.hidden){cancelAll();return}
 if(iOS&&!stop&&!paused&&ident&&!live&&!ws&&!parked&&!leaving){routeStart();return}
 if(stop===paused)return;
 paused=stop;
 ++bleAttempt;
 clearTimeout(routeTimer);clearTimeout(usbCheck);
 if(stop){
  micRequest=null;
  detach();
  return;
 }
 usbOnly=false;
 parked=false;
 tries=0;
 if(nativeManual){nativeHost('http://localhost:'+nativeConfig.hosts.find(h=>h.lan===wifiURL).port,'usb');return}
 if(ident)routeStart();
 else nativePair();
}
window.nativeActive=on=>{foreground=on;lifecycle()};
document.addEventListener('visibilitychange',lifecycle);
if(window.NT9||window.webkit?.messageHandlers?.nt9)postNative('ready');

// A reversed TCP stream can survive removal of its mapping. Use the existing
// heartbeat and require two missed fresh connections before switching.
let checking=null,missed=null;
async function checkUSB(link){
 if(!localHost||medium!=='usb'||!live||!autoSwitchM2()||checking===link)return;
 checking=link;
 const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),600);
 let ok=false;
 try{
  const r=await fetch('/nt9-link',{method:'HEAD',redirect:'error',cache:'no-store',signal:stop.signal});
  ok=r.status===204&&r.headers.get('x-nt9-link')===usbTag;
 }catch{}finally{clearTimeout(timer);if(checking===link)checking=null}
 if(link!==ws||paused||!live)return;
 if(ok)missed=null;
 else if(missed===link){missed=null;drop()}
 else missed=link;
}

// Both peripherals expose the same service. R6 authenticates per origin,
// then the ready frame identifies the actual host before any control is sent.
function matchesProfile(m){
 if(!profile||profile.ble!==expectedBT)return false;
 const leo=profile.ble==='NT9 Leo';
 return !!m.state&&Boolean(m.state.portable?.leo)===leo&&
  (m.host===profile.name||(leo&&m.host==='NT9 · Leo'));
}
function returnToHost(){
 if(!window.nt9FallbackSlot||leaving||paused)return false;
 leaving=true;
 ++bleAttempt;clearTimeout(routeTimer);clearTimeout(usbCheck);
 detach();
 postNative('hostFailed');
 return true;
}
const connectR6=connect;
connect=(pair,manualWifi=false)=>{
 if(leaving||paused||document.hidden)return;
 // Never recycle a characteristic object or negotiated MTU across GATT sessions.
 if(medium==='ble'&&btDevice)btDevice=peer(btDevice.id);
 const before=ws;
 connectR6(pair,manualWifi);
 const link=ws;
 if(!link||link===before)return;
 const receive=link.onmessage,closed=link.onclose;
 link.onclose=()=>{
  if(link!==ws)return;
  // A service restart rotates usbTag. Only compare tags while a live
  // authenticated transport still vouches for the old instance.
  usbTag='';
  if(!returnToHost())closed();
 };
 link.onmessage=event=>{
  if(link!==ws||paused||leaving)return;
  let m;
  try{m=JSON.parse(event.data)}catch{return}
  if(m?.type==='bye'&&returnToHost())return;
  if(m?.type==='ready'&&!matchesProfile(m)){
   if(returnToHost())return;
   ++bleAttempt;clearTimeout(routeTimer);clearTimeout(usbCheck);
   detach();btDevice=null;hostName=profile?.name||'';
   connections(t('route.interrupted'));
   return;
  }
  if(!pair&&ident&&m?.type==='bye'&&
     ['shutdown','desktop_unavailable','host_unavailable','idle'].includes(m.reason)){
   clearTimeout(routeTimer);
   if(medium==='ble'){link.close();return}
   // Keep the delay bounded even if a reachable service has no desktop.
   link.onclose=null;ws=null;link.close();goOffline(t('reconnecting'));
   clearTimeout(retry);
   const ticket=bleAttempt;
   retry=setTimeout(()=>{
    if(!ws&&!paused&&!parked&&!leaving&&ticket===bleAttempt&&ident)routeStart();
   },Math.min(8000,500*2**tries++));
   return;
  }
  const result=receive(event);
  if(m?.type==='ready'&&link===ws&&live){
   window.nt9FallbackSlot=0;
   postNative('hostReady',String(nativeConfig.hosts.indexOf(profile)+(localHost?0:2)));
  }
  return result;
 };
};
// Android adapter broadcasts only accelerate an existing automatic retry.
// A user cancellation, explicit USB selection or terminal bye stays parked.
window.nativeRadioOn=()=>{
 if(leaving||paused||parked||document.hidden||ws||!ident||usbOnly||
    medium!=='ble'||!autoSwitchM2()||!store.get('blePeer'))return;
 clearTimeout(retry);
 routeStart();
};
