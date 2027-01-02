import {prepareAndroid} from './android/prepare.mjs';
import {prepareIOS} from './ios/prepare.mjs';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const platform=process.argv[2];
if(!['ios','android'].includes(platform))throw Error('platform');
const out=new URL('./build/'+platform+'/assets/',import.meta.url);
mkdirSync(out,{recursive:true});
// Keep per-installation Wi-Fi origins out of git. Changing an origin changes its identity store.
const localFile=new URL('./hosts.local.json',import.meta.url);
const lan=existsSync(localFile)?JSON.parse(readFileSync(localFile,'utf8')):['https://mac-m4.local:9910','https://leo.local:9909'];
if(!Array.isArray(lan)||lan.length!==2||lan.some(x=>new URL(x).protocol!=='https:'||new URL(x).origin!==x)||lan[0]===lan[1])throw Error('Expected two distinct HTTPS origins');
const hosts=[
 {name:'mac-M4',ble:'NT9',port:9910,lan:lan[0]},
 {name:'Leo',ble:'NT9 Leo',port:9911,lan:lan[1]}
];
// Stable origin slots 2 and 3 must never move: WKWebView scopes pair keys to each origin.
// Slot 4 uses a local-only origin, so a new Intel host needs no fixed IP or TLS exception.
hosts.push({name:'Mac-Intel',ble:'NT9-I',port:9912,lan:'https://nt9-intel.invalid:9912',bleOnly:platform!=='ios'});
const intelOrigin=platform==='ios'?prepareIOS(lan):prepareAndroid(lan,process.argv[3]);
const intel={name:'Mac-Intel',ble:'NT9-I',port:9912,lan:intelOrigin,usbSlot:5};
const routes=platform==='android'?[...hosts,intel]:hosts;
for(const [i,h] of routes.entries()){
 const profiles=platform==='android'&&i!==2?[hosts[0],hosts[1],intel]:hosts;
 const usb='http://localhost:'+h.port;
 for(const origin of h===intel?[usb]:platform==='ios'||h.bleOnly?[h.lan]:[usb,h.lan]){
  const local=origin===usb, id=h.usbSlot??(i+(local?0:2));
  const meta=(k,v)=>'<meta name="nt9-'+k+'" content="'+v+'">';
  let html=read('../client/index.html');
  function patch(from,to){
   if(html.split(from).length!==2)throw Error('R6 hook changed '+from);
   html=html.replace(from,()=>to);
  }
  patch('<head>','<head>'+meta('host',h.name)+meta('ble',h.ble)+meta('lan',h.lan)+(platform==='android'&&!h.bleOnly?meta('usb',h.port):''));
  patch('</style>',read('../client/r6.css')+'\n'+read('shared/Setup.css')+'\n</style>');
  patch('/* ---------- start ---------- */',read('../client/r6.js')+'\n'+read(platform==='android'?'android/bridge.js':'bridge.js')+'\n'+read(platform==='android'?'android/Pairing.js':'shared/Pairing.js')+'\n'+read('shared/Setup.js')+(platform==='android'?'\n'+read('shared/PhoneAudio.js'):''));
  patch('cachePage();','offlineUI=true;');
  patch(html.match(/async function keepAwake.*$/m)[0],"async function keepAwake(){}");
  patch("function ping(){if(!ws||ws.readyState!==1)return;", "function ping(){if(!ws||ws.readyState!==1)return;checkUSB(ws);");
  patch("const k=await crypto.subtle.generateKey", "const session=bleAttempt;const k=await crypto.subtle.generateKey");
  patch("connect({code,key:k.privateKey,pub:b64(await crypto.subtle.exportKey('spki',k.publicKey))});",
    "const pub=b64(await crypto.subtle.exportKey('spki',k.publicKey));if(session===bleAttempt&&!paused)connect({code,key:k.privateKey,pub});");
  patch("const wantsFull=()=>store.get('fullscreen')==='1';","const wantsFull=()=>false;");
  patch("for(const [selector,handler] of Object.entries(lookBind(()=>m2('display'))))",
   "add(buttonM2('dedicated',''));modeButton();for(const [selector,handler] of Object.entries(lookBind(()=>m2('display'))))");
  const visibility=html.indexOf("document.addEventListener('visibilitychange',()=>{\n if(document.hidden){cancelAll()");
  if(visibility<0)throw Error('R6 visibility hook');
  patch(html.slice(visibility,html.indexOf("addEventListener('pagehide',cancelAll)",visibility)),'');
  patch("function connect(pair,manualWifi=false){","function connect(pair,manualWifi=false){if(paused||document.hidden)return;");
  patch('if(!ident||ws||document.hidden)return;', 'if(paused||!ident||ws||document.hidden)return;');
  patch('if(!ident||ws||parked||document.hidden)return;', 'if(paused||!ident||ws||parked||document.hidden)return;');
  patch("if(w===ws)send0({type:'auth'", "if(!paused&&w===ws)send0({type:'auth'");
  patch("if(medium==='wifi')return connect();","if(medium==='wifi'){medium=network;return routeStart()}");
  patch("if(autoSwitchM2()&&lanReturn&&!pair&&ident&&!usbOnly){","if(autoSwitchM2()&&lanReturn&&!pair&&ident&&!usbOnly&&medium!=='ble'){");
  patch("detach();location.assign(origin+location.pathname+'#'+via)","nativeHost(origin,via)");
  // Native host selection is limited to the packaged profiles.
  patch("let hosts=[];", "const hosts=nativePeers();");
  patch("try{hosts=JSON.parse(store.get('hosts6','[]')).filter(validPeer).slice(0,16)}catch{}",'');
  const scan=html.slice(html.indexOf('  const can=live&&ws?.readyState===1;'),html.indexOf(' function hostButton('));
  patch(scan,"  draw('Mac / Leo',false);\n }\n");
  patch("if(location.pathname==='/r6/')", "");
  { // One pairing, input selection and reconnection path for both native apps.
   patch("draw('Mac / Leo',false)", "draw('Mac / Leo / Intel',false)");
   patch("(stale?L('上次发现','Recent'):'Wi-Fi')+' · '+new URL(h.origin).host", "h.name==='Mac-Intel'&&android?'USB-C · BLE · Wi-Fi':'Bluetooth · Wi-Fi'");
   if(h.bleOnly){
    patch("+b('wifi','Wi-Fi',!!wifiURL)", "");
    patch("if(id==='wifi'){\n   if(!wifiURL)return;", "if(id==='wifi'){\n   return;");
    patch("L('USB-C 优先，断开切 BLE · Wi-Fi 仅手动','USB-C → BLE · Wi-Fi manual only')", "L('蓝牙自动重连','Bluetooth reconnect')");
   }
   patch("if(!S?.dictate?.mode){toast(why(", "postNative('micStage','host-key');if(!S?.dictate?.mode){toast(why(");
   // Keep the Web Audio graph running without sending captured samples to playback.
   patch("if(mic&&mic===p.session&&(held>=T.longMs||!inside))", "if(mic&&mic===p.session)postNative('micStage',held>=T.longMs?'hold-release':inside?'tap-latched':'cancelled');if(mic&&mic===p.session&&(held>=T.longMs||!inside))");
   patch("if(mic){micStop(t('mic.phoneStopped'));return}", "if(mic){postNative('micStage','tap-stop');micStop(t('mic.phoneStopped'));return}");
   // A 6800 bps, 60 ms CBR frame is 51 bytes. The full v1 JSON line
   // including conn, 5-digit sid, 4-digit sequence and newline is <=141 or
   // 212 bytes. BluetoothLink elides op=data for session-aware hosts only.
   // Still check the actual serialized size in case the encoder deviates.
   patch('if(m.frames.length<2)return;', 'if(m.frames.length<(medium==="ble"&&ws?.device?.audioMtu>=141&&ws.device.audioMtu<212?1:2))return;');
   patch('if(audio&&age>200)return;', 'if(audio&&age>200){postNative("micStage","drop-stale");return}');
   patch('const data=packet.data;', 'const data=packet.data;if(audio&&this.rx.writeAudio&&data.length<=this.device.audioMtu){await this.rx.writeAudio(data);return}');
   patch('if(m.ws!==ws||!live||ws.bufferedAmount>16384||ws.depth>3)return;', 'if(m.ws!==ws||!live||ws.bufferedAmount>16384||ws.depth>3){postNative("micStage","drop-queue");return}');
   patch('if(mic!==m||!m.ready||m.encoder.encodeQueueSize>4)return;', 'if(mic!==m||!m.ready)return;if(m.encoder.encodeQueueSize>4){postNative("micStage","drop-encoder");return}');
   // For audio the native bridge knows the actual CoreBluetooth write limit
   // by the first handshake response. Mac advertises a fallback of 20.
   patch('const size=this.payload||(audio?220:20);','const size=audio&&this.device.mtu?this.device.mtu:(this.payload||(audio?220:20));');
   patch("ident=await loadId();","ident=await loadId();if(nt9Setup.boot())return;");
   patch("function nativePair(){","function nativePair(){if(nt9Setup.picking())return;");
   patch("store.set('lang',lang=v);","nt9Setup.save('lang',lang=v);");
   patch("store.set('theme',theme=b.dataset.theme);","nt9Setup.save('theme',theme=b.dataset.theme);");
   patch("$('#diagM2').onclick=()=>querySettings()", "nt9Setup.system(add);$('#diagM2').onclick=()=>querySettings()");
   patch("function goOffline(text){","function goOffline(text){nt9Setup.disconnected();");
   patch("render();ping();keepAwake();if(store.get('setup')!=='1')sheetWelcome();else closeSheet()", "render();ping();keepAwake();if(nt9Setup.authenticated(m))return;if(store.get('setup')!=='1'){store.set('setup','1');mode=base='agent'}if(!(w.silent&&sheet.classList.contains('prefs')))closeSheet()");
   patch("async function startPair(raw){","async function startPair(raw,nearby=false){");
   patch("if(!/^[0-9]{4}$/.test(code))", "if(!(nearby&&(medium==='ble'||(cableAndroid&&localHost&&medium==='usb'))&&code==='')&&!/^[0-9]{4}$/.test(code))");
   if(platform==='android'&&(i===1||i===0||h===intel)){
    patch("code:pair.code,key:pair.pub", "code:pair.code,...(localHost&&medium==='usb'&&!pair.code?{usbEnroll:1}:{}),key:pair.pub");
   }
   patch("const resume=hostName===m.host&&S?.portable?.leo&&BASES.includes(mode);","const resume=w.silent&&hostName===m.host;");
   patch("cancelAll();if(mode==='dict'||mode==='pad'||inInput())setMode(base);render();","cancelAll();if(mode==='dict')setMode(base);render();");
   patch("if(was&&lost)toast(t('link.lost'),true);","if(was&&lost&&medium!=='ble')toast(t('link.lost'),true);");
   patch('</style>', '#app .m2 #code{border:2px solid var(--a);border-radius:10px;color:var(--text);background:var(--tile);padding:8px 12px;flex:1.25;min-width:0;font-size:17px;min-height:44px;box-sizing:border-box}#app .m2 #code::placeholder{color:var(--sub);font-size:15px;letter-spacing:normal;text-transform:none}#app .m2 #pairNote{color:var(--sub)}#app .m2 #go{flex:1;min-height:44px;background:var(--a);color:#0c1216}</style>');
   patch('body.replaceChildren(hosts,choices);','if(!ident){nativeEnrollment(body,nav,hosts,choices);nt9Setup.enrollment();return}body.replaceChildren(hosts,choices);');
   patch("if(deep)return;\n  if(cat==='link')", "if(!ident&&cat==='display'){nav.querySelectorAll('button').forEach(b=>b.disabled=!['link','display'].includes(b.dataset.m2));$('#close').onclick=()=>sheetPair()}if(deep)return;\n  if(cat==='link')");
   patch("else if(m.type==='pair_wait')sheetCheck(pair.check);","else if(m.type==='pair_wait'){stopProgress(w);sheetCheck(pair.check)}");
   patch("ws=null;if(medium==='ble'){bleLost(w);","ws=null;if(pair&&!ident){goOffline();sheetPair(medium==='ble'?nativeText('蓝牙连接中断，请检查权限和主机广播后重试','Bluetooth interrupted. Check permission and host advertising.'):medium==='usb'?t('pair.lost'):nativeText('Wi-Fi 连接失败，请检查局域网和主机证书','Check the local network and host certificate.'));return}if(medium==='ble'){bleLost(w);");
   patch("if(localHost)return choose('usb');++bleAttempt;detach();sheetSettings()", "if(localHost)return choose('usb');++bleAttempt;detach();if(!ident)sheetPair();else sheetSettings()");
   if(platform==='ios'&&!h.bleOnly)patch("L('USB-C 优先，断开切 BLE · Wi-Fi 仅手动','USB-C → BLE · Wi-Fi manual only')","L('BLE 自动重连 · Wi-Fi 仅手动','BLE reconnect · Wi-Fi manual only')");
  }

  patch("const via=location.hash.slice(1),code=new URLSearchParams(via).get('p');","const via='',code=null;");
  if(platform==='android'&&i===1){
   // A retained connection sheet must reflect the authenticated route, not the last button tapped.
   patch("if(!(w.silent&&sheet.classList.contains('prefs')))closeSheet()", "if(!(w.silent&&sheet.classList.contains('prefs')))closeSheet();else if(!sheet.hidden&&sheet.querySelector('.m2 #pingM2'))advanced('link')");
   patch("if(was&&lost&&medium!=='ble')", "if(was&&ident&&!leaving&&!sheet.hidden&&sheet.querySelector('.m2 #pingM2'))advanced('link');if(was&&lost&&medium!=='ble')");
   patch("try{m=JSON.parse(event.data)}catch{return}", "try{m=JSON.parse(event.data)}catch{if(medium==='ble')postNative('leoPhase','bad-frame');return}if(medium==='ble'&&['challenge','ready','pong'].includes(m?.type)&&!link.seenPong){postNative('leoPhase',m.type);if(m.type==='pong')link.seenPong=true}");
   patch("if(m?.type==='ready'&&link===ws&&live){","if(m?.type==='ready'&&link===ws&&live){if(medium==='ble')postNative('leoPhase','live');");
   // The USB broadcast and socket-close callback can race. Only the live USB
   // socket may hand off. A stale broadcast never interrupts BLE or manual Wi-Fi.
   patch("let checking=null,missed=null;", `let checking=null,missed=null;
window.nt9LeoUnplug=()=>{
 if(!localHost||medium!=='usb'||!autoSwitchM2()||!live||!ws||!ident||parked||leaving||paused||document.hidden)return;
 usbOnly=false;drop();
};
function leoHandshakeDeadline(w,ms){
 clearTimeout(w.timeout);
 w.timeout=setTimeout(()=>{
  if(ws===w&&!live&&!paused&&!leaving&&!parked&&medium==='ble'){
   postNative('leoPhase','watchdog');w.close('handshake');
  }
 },ms);
}`);
   patch("this.stage='auth';this.readyState=1;this.send('NT9/1');","this.stage='auth';this.readyState=1;if(ident&&knownPeer(this))leoHandshakeDeadline(this,3000);this.send('NT9/1');");
   patch("nonce=m.nonce;if(pair)", "if(!pair&&ident&&medium==='ble')leoHandshakeDeadline(w,4000);nonce=m.nonce;if(pair)");
   patch("choose=async(id,...args)=>{","choose=async(id,...args)=>{if(id==='ble'&&medium==='ble'&&!live&&ws&&ident&&knownPeer(ws))return;");
  }
  if(platform==='android'&&local){
   patch("function watchCable(){","let keepIntelBLE=false;const selectIntelRoute=choose;choose=(id,...args)=>{keepIntelBLE=id==='ble';return selectIntelRoute(id,...args)};function watchCable(){if(keepIntelBLE&&medium==='ble')return;");
   patch("if(!cableAndroid||!localHost||paused||leaving||ident||ws||!$('#code')||$('#code').value)return;", "if(ident&&keepIntelBLE&&medium==='ble'&&!paused&&!leaving&&!press&&!pending.size&&!leftButton&&!pad&&!swipe&&$('#voiceSign').hidden){keepIntelBLE=false;watchCable();return}if(!cableAndroid||!localHost||paused||leaving||ident||ws||!$('#code')||$('#code').value)return;");

   if(h===intel||i===0)patch("if(handoff&&medium==='usb'&&!usbOnly&&peer&&navigator.bluetooth){","if(handoff&&medium==='usb'&&!usbOnly&&!peer&&navigator.bluetooth&&btDevice){startBluetooth(btDevice);if(ws)ws.autoUSB=true;return}\n if(handoff&&medium==='usb'&&!usbOnly&&peer&&navigator.bluetooth){");
   if(h===intel||i===0)patch("const device=btDevice||await Promise.race","const device=btDevice||(!store.get('blePeer')?peer(''):null)||await Promise.race");
  }
  patch('if(routeStart)return routeStart(via);',local?'return routeStart(via);':"return routeStart(nativeManual?'select':via);");
  patch("}else sheetPair();\n})();","}else nativePair();\n})();");
  patch("detach();location.assign(target+location.pathname+'#usb');","nativeHost(target,'usb');");
  if(platform==='ios'){
    const raw=html.match(/new WebSocket\(viaLAN[^;]+/)[0];
    patch(raw,"new NativeLAN()");
    patch("viaLAN?location.origin+'>'+wifiURL:location.origin", "profile.ble==='NT9-I'?'"+intelOrigin+"':location.origin");
    patch("if(medium==='wifi'){medium=network;return routeStart()}","if(medium==='wifi'){parked=true;sheetSettings();return}");
    patch("const profile=nativeConfig.hosts.find",read("ios/LocalLink.js")+"\n;const profile=nativeConfig.hosts.find");
  }
  patch("const $=s=>", 'const nativeConfig='+JSON.stringify({platform,hosts:profiles})+';\nconst $=s=>');
  const digest=createHash('sha256').update(html.split('<script>')[1].split('</script>')[0]).digest('base64');
  const styles=createHash('sha256').update(html.split('<style>')[1].split('</style>')[0]).digest('base64');
  const policy="default-src 'none'; script-src 'sha256-"+digest+"'; style-src 'sha256-"+styles+"'; img-src data:; base-uri 'none'; form-action 'none'; connect-src "+(platform==="ios"||h.bleOnly?"'none'":"wss://"+h.lan.slice(8))+(platform==='android'&&!h.bleOnly?' '+usb+' ws://localhost:'+h.port:'');
  patch('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+policy+'">');
  writeFileSync(new URL(id+'.html',out),html);
  writeFileSync(new URL(id+'.url',out),origin+'/r6/');
 }
}
