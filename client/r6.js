// Loaded only at /r6. Use the paired client's existing transport and gesture stack.
(()=>{
 const L=(zh,en)=>lang.startsWith('zh')?zh:en;
 const old={tileSettings,tapKey,send,sheetWelcome,advanced,wsView,render,keyDown,release,voiceState,cancelAll,onAck,tapCell,setMode,onDictate};
 let adapted=false;
 function adaptLabels(){
  if(adapted||!S?.portable?.leo)return;
  adapted=true;
  for(const row of Object.values(TEXT))for(const i of [0,1,2])if(row[i])row[i]=row[i].replace(/Mac/g,'Leo');
  for(const k of ['mic.needRoute','mic.driver','mic.notReady']){
   if(TEXT[k]){TEXT[k][0]='Check Typeless and the Leo audio route';TEXT[k][1]='请检查 Leo 的 Typeless 和音频通路'}
  }
  for(const k of Object.keys(tileApps))if(!['terminal','finder','firefox','textedit'].includes(k))delete tileApps[k];
  appNames.textedit='Scratch';
  Object.assign(tileApps,{terminal:'NeoST',finder:'NeoFM',textedit:'Scratch'});
  for(const k of Object.keys(tileKeys))tileKeys[k]=tileKeys[k].replace('⌘','Ctrl').replace('⌃','Ctrl');
  Object.assign(tileKeys,{prev:'Alt ←',next:'Alt →',word:'Ctrl ⌫',line:'Ctrl U'});
 }
 tileSettings=(...args)=>{
  old.tileSettings(...args);
  if(S?.portable?.leo){
   const phrase=sheet.querySelector('[data-opt="phrase"]');
   if(phrase)phrase.textContent=phrase.textContent.replace('Mac','Leo');
  }
 };
 let magicAt=-Infinity;
 tapKey=(i,down,up)=>{
  if(i===2&&S?.inputV1){
   const twice=mode==='magic'&&down-magicAt<=300;
   magicAt=twice?-Infinity:up;
   magicPage=twice?1:0;
   setMode('magic');return
  }
  magicAt=-Infinity;old.tapKey(i,down,up);
 };
 send=(action,args,el)=>{
  if(S?.portable&&mode==='dict'&&['del.char','pad.tidy'].includes(action))
   return old.send('input.key',{code:51,mods:action==='pad.tidy'?4:0},el);
  return old.send(action,args,el);
 };
 sheetWelcome=phone=>{
  old.sheetWelcome(S?.portable&&!S.phoneAudio?false:phone);
  if(S?.portable){
   $('#setupPhone').hidden=!S.phoneAudio;
   $('#setupMac').textContent=hostName;
   $('#micInfo').textContent=$('#setupPhone').classList.contains('on')?t('mic.usePhone'):L('使用主机麦克风','Use host microphone');
  }
 };
 const ownName=decodeURIComponent(document.querySelector('meta[name="nt9-host"]')?.content||'');
 const currentName=()=>hostName||ownName||location.host;
 const usbPort=Number(document.querySelector('meta[name=nt9-usb]')?.content);
 const usbURL=localHost?location.origin:usbPort?'http://localhost:'+usbPort:null;
 if(!localHost&&usbURL)routeCable=async()=>await cable()?usbURL:null;
 // A remembered setting or URL fragment never grants Wi-Fi control.
 try{sessionStorage.removeItem('nt9.manualWifi')}catch{}
 async function cable(){
  if(!usbURL)return false;
  const timer=new AbortController(),id=setTimeout(()=>timer.abort(),650);
  try{
   const r=await fetch(usbURL+'/nt9-link',{method:'HEAD',cache:'no-store',credentials:'omit',redirect:'error',signal:timer.signal});
   return r.status===204&&!!r.headers.get('x-nt9-link')
  }catch{return false}finally{clearTimeout(id)}
 }
 function go(origin,via){
  clearTimeout(retry);clearTimeout(usbCheck);++bleAttempt;
  detach();location.assign(origin+location.pathname+'#'+via)
 }
 const originalChoose=choose;
 choose=async(id,...args)=>{
  if(id==='wifi'){
   if(!wifiURL)return;
   if(!ident||localHost&&!lanReturn){
    if(localHost)return go(wifiURL,'select');
    sheetPair();return
   }
   if(live&&medium==='wifi'){closeSheet();return}
   ++bleAttempt;detach();medium='wifi';closeSheet();connect(null,true);return
  }
  if(id==='usb'&&usbURL&&usbURL!==location.origin){
   if(await cable())go(usbURL,'usb');
   else if($('#resultM2'))$('#resultM2').textContent=L('未检测到此主机的 USB','No USB link to this host');
   return
  }
  if(id==='ble')usbOnly=false;
  if(id==='ble'&&!ident){sheetPair(t('bt.first'));return}
  if(id==='ble'&&live&&medium==='ble'){closeSheet();return}
  return originalChoose(id,...args);
 };
 function refreshRoute(){
  const root=sheet.querySelector('.m2 [data-path=usb]')?.parentNode;
  if(!root)return;
  const usb=root.querySelector('[data-path=usb]'),ble=root.querySelector('[data-path=ble]');
  const target=root.nextElementSibling?.parentElement.querySelector('#resultM2');
  if(expectedBT)ble.textContent='BLE · '+expectedBT;
  if(!live)for(const b of root.children)b.classList.remove('on');
  usb.disabled=!localHost;usb.setAttribute('aria-busy','true');
  const check=target?.textContent;
  cable().then(ok=>{
   if(!root.isConnected)return;
   usb.removeAttribute('aria-busy');usb.disabled=!ok;
   const first=ok?usb:ble;
   if(!live)first.classList.add('suggest');
   if(target&&target.textContent===check&&autoSwitchM2()){
    target.textContent=(ok?L('已检测到 USB-C','USB-C detected'):L('未检测到 USB · 优先 BLE','No USB · BLE preferred'))+'　·　'+L('Wi-Fi 仅手动','Wi-Fi manual only')
   }
  })
 }
 // Navigate first so this Host's own IndexedDB identity is used. No credentials in the URL.
 routeStart=async mode=>{
  if(!ident||ws||document.hidden)return;
  const ticket=++bleAttempt;
  clearTimeout(retry);clearTimeout(usbCheck);
  const valid=()=>ticket===bleAttempt&&!document.hidden&&ident&&!ws;
  const showRoutes=()=>{hostName=ownName;parked=true;sheetSettings()};
  if(mode==='select'){showRoutes();return}
  const auto=autoSwitchM2();
  const usb=(localHost||auto)&&await cable();
  if(!valid())return;
  if(usb){
   if(!localHost)return go(usbURL,'usb');
   medium='usb';connect();return
  }
  if(auto||medium==='ble'){
   const device=btDevice||await Promise.race([savedPeer(),new Promise(r=>setTimeout(()=>r(null),700))]);
   if(!valid())return;
   if(device){startBluetooth(device);return}
  }
  showRoutes();
  if(localHost&&auto){parked=false;medium='usb';again(false)}
 };
 routeLost=()=>{
  if(!ident||!sheet.hidden)return;
  sheetSettings()
 };
 function validPeer(h){
  try{
   const u=new URL(h.origin);
   return u.protocol==='https:'&&u.origin===h.origin&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/.test(u.hostname)&&
    typeof h.name==='string'&&h.name.length<=64&&h.origin!==wifiURL;
  }catch{return false}
 }
 let cancelScan=()=>{};
 function hosts6(back){
  cancelScan();
  let hosts=[];
  try{hosts=JSON.parse(store.get('hosts6','[]')).filter(validPeer).slice(0,16)}catch{}
  const draw=(note,stale)=>{
   const entries=[[location.origin,currentName(),live?'✓ '+mediumLabel():t('offline')]];

   for(const h of hosts)entries.push([h.origin,h.name,(stale?L('上次发现','Recent'):'Wi-Fi')+' · '+new URL(h.origin).host]);
   prefsOpen(prefTitle('Host',true)+'<div class="list6" id="hosts6">'+entries.map(([origin,label,detail],i)=>
    '<button data-host6="'+i+'"'+(i?'':' aria-current="true"')+'><span>'+esc(label)+'</span><small>'+esc(detail)+'</small>'+(i?' ›':'')+'</button>').join('')+
    '<button id="refresh6"><span>↻ '+L('刷新','Refresh')+'</span><small>'+esc(note)+'</small></button></div>',{
     '#prefBack':back,'#close':leavePrefs,'#refresh6':()=>hosts6(back),
     '[data-host6]':b=>{
      const i=Number(b.dataset.host6);
      if(!i){if(ident)m2('link');else back();return}
      go(entries[i][0],'select');
     }
    });
  };
  const can=live&&ws?.readyState===1;
  draw(can?L('搜索局域网…','Searching LAN…'):L('上次发现','Recent'),true);
  if(!can)return;
  const list=$('#hosts6'),socket=ws;
  const done=e=>{
   let m;try{m=JSON.parse(e.data)}catch{return}
   if(m.type!=='hosts'||!Array.isArray(m.hosts))return;
   cancelScan();
   const fresh=m.hosts.filter(validPeer);
   if(fresh.length){hosts=fresh;store.set('hosts6',JSON.stringify(hosts))}
   if(!fresh.length&&list.isConnected){draw(L('上次发现','Recent'),true);return}
   if(list.isConnected)draw(hosts.length?L('局域网','Local network'):L('未发现其他主机','No other hosts found'),false);
  };
  const timer=setTimeout(()=>{cancelScan();if(list.isConnected)draw(t('offline'),true)},3000);
  cancelScan=()=>{clearTimeout(timer);socket.removeEventListener('message',done)};
  socket.addEventListener('message',done);
  send0({type:'hosts',conn});
 }
 function hostButton(parent,back){
  if(!parent)return;
  const b=document.createElement('button');
  b.id='pickHost6';b.textContent='Host · '+currentName()+' ›';
  b.onclick=()=>hosts6(back);parent.prepend(b);
 }
 const pairSheet=sheetPair;
 sheetPair=(msg)=>{pairSheet(msg);hostButton(sheet.querySelector('div'),()=>sheetPair(msg))};
 $('#host').onclick=()=>hosts6(leavePrefs);
 advanced=(cat,...args)=>{
  old.advanced(cat,...args);
  if(cat==='link')hostButton(sheet.querySelector('article'),()=>advanced('link'));
  if(S?.portable&&$('#hostMic')){
   $('#hostMic').textContent=hostName;
   $('#phoneMic').hidden=$('#micTest').hidden=!S.phoneAudio;
   $('#micInfo').textContent=L('由主机采音。轻点启停，长按松开结束。','Host microphone. Tap to toggle or hold to talk.');
  }
 };
 const name=n=>S?.layout?.names?.[n-1]||t('desk.n',{n});
 let last=0,previous=0;
 wsView=()=>{
  const w=S?.workspace;
  if(!w?.direct.some(Boolean))return old.wsView();
  return nine(n=>{
   const ok=w.direct[n-1],cur=w.current===n,count=w.counts?.[n-1];
   const no=w.count&&n>w.count?'no_space':'no_hotkey';
   const desc=[!ok?t(no==='no_space'?'none':'noShortcut'):cur?L('当前','Current'):previous===n?L('上一个','Previous'):'',
    count==null?'':count?count+L(' 个窗口',count===1?' window':' windows'):L('空闲','Empty')].filter(Boolean).join(' · ');
   return cell('data-act="ws.goto" data-slot="'+n+'"'+(ok?'':' data-no="'+no+'"'),
    'space6 '+(ok?'':'off ')+(cur?'cur':''),
    '<b>'+n+'</b><div><strong>'+esc(name(n))+'</strong><small>'+esc(desc)+'</small></div>'+(count?'<i></i>':''),n+' '+name(n)+' '+desc);
  });
 };
 let tapped=0;
 tapCell=(el,held)=>{
  if(el.dataset.act==='places'&&el.classList.contains('gui')&&S?.leoRecall){
   showAll(el.dataset.cli);$('#restoreList')?.click();return
  }
  if(el.dataset.act==='ws.goto'&&+el.dataset.slot===S?.workspace?.current){
   if(performance.now()-tapped<T.doubleMs&&tapped){tapped=0;send('ws.back',{});return}
   tapped=performance.now();return;
  }
  tapped=0;old.tapCell(el,held);
 };
 render=()=>{
  const n=S?.workspace?.current;
  if(S?.portable&&!S.phoneAudio&&store.get('phoneMic')==='1')store.set('phoneMic','0');
  if(holding&&started&&S?.portable?.leo&&S.dictate?.on===false&&performance.now()-started>1800&&
    !Array.from(pending.values()).some(p=>p.action==='dictate'))finish();
  if(n&&last!==n){previous=last;last=n}
  adaptLabels();
  if(S?.leoRecall)S.recall=S.leoRecall;
  old.render();
  if(mode==='magic'&&S?.inputV1){
   const tools=$('#laneTools');tools.hidden=false;
   tools.innerHTML='<button id="assign6">'+L('自定义','Customize')+'</button><button id="enter6" aria-label="Enter">↵</button>';
   $('#assign6').onclick=()=>{magicPage=1;render();tileSettings()};
   $('#enter6').onclick=()=>send('pad.enter',{});
  }
  if(mode==='agent'&&!allOf&&S?.leoRecall){
   for(const el of panel.querySelectorAll('.gui[data-cli]')){
    const c=el.dataset.cli,x=channels().find(y=>y.cli===c);
    if(!x||!el.dataset.no)continue;
    const count=x.places.filter(p=>!p.live).length;
    el.classList.remove('off');delete el.dataset.no;
    el.dataset.act='places';
    el.textContent=count?t('restore')+' · '+count:t('new.plus');
    el.setAttribute('aria-label',nick(c)+' '+el.textContent);
   }
  }
  if(mode==='ws'){
   const tools=$('#laneTools');tools.hidden=false;
   tools.innerHTML='<button id="names6">'+L('编辑名称','Edit names')+'</button>';
   $('#names6').onclick=edit;
  }
  if(n&&(mode==='ws'||mode==='dict'))$('#host').textContent=name(n)+' · '+hostName;
  tick();
 };
 function edit(){
  const layout=S?.layout;
  if(!layout?.names||!live){toast(L('配置不可用，请检查 Host YAML','Check host YAML or connection'),true);return}
  const {names,revision}=layout;
  prefsOpen('<header><button id="exit6">'+t('cancel')+'</button><strong>'+t('key.ws')+'</strong><button id="save6">'+L('保存','Save')+'</button></header>'+
    '<div class="edit6">'+names.map((s,i)=>'<label>'+(i+1)+'<input maxlength="32" autocomplete="off" placeholder="'+esc(t('desk.n',{n:i+1}))+'" value="'+esc(s)+'"></label>').join('')+'</div><small id="msg6">'+esc(hostName)+' · workspaces.yaml</small>',{
    '#exit6':closeSheet,'#save6':b=>{
     if(send('ws.names',{names:Array.from(sheet.querySelectorAll('input'),x=>x.value.trim()),revision})){
      b.disabled=true;
      setTimeout(()=>{if(b.isConnected)b.disabled=false},5100)
     }
    }});
 }
 onAck=m=>{
  const a=pending.get(m.id)?.action;
  old.onAck(m);
  if(medium==='ble'&&S?.portable?.leo&&a?.startsWith('ws.')&&m.final&&m.status==='confirmed'&&
     S.workspace&&Number.isInteger(m.detail?.desktop)){
    S.workspace.current=m.detail.desktop;
    if(mode==='ws'){if(press||swipe)dirty=true;else render()}
  }
  if(a==='ws.names'&&m.final){
   if(m.detail?.layout){S.layout=m.detail.layout;if($('#save6'))closeSheet();else render()}
   else if($('#save6')){
    $('#save6').disabled=false;
    $('#msg6').textContent=m.reason==='workspace_conflict'?L('配置已变更，请重新打开编辑','Config changed. Reopen editor.'):L('保存失败，请检查名称或 Host 权限','Check names or host permissions');
   }
  }
 };
 // The timer follows dispatch, never pretends to be a transcription result.
 let started=0,clock=0,holding=false,queued=0,nextStart=0;
 // Typeless can still be processing the preceding utterance after closing its source.
 // Keep the new intent local and cancelable. Never send a delayed press after release.
 function requestStart(){
  queued=0;
  if(!live||mode!=='dict'||document.hidden||!sheet.hidden)return;
  if(S?.portable?.leo){
   const waiting=Array.from(pending.values()).some(p=>p.action==='dictate');
   const delay=waiting?75:nextStart-performance.now();
   if(delay>0){queued=setTimeout(requestStart,delay);tick();return}
  }
  holding=send('dictate',{phase:'press'});
  keepAlive(holding);tick();
 }
 function tick(){
  const el=$('#time6');if(!el)return;
  const s=Math.floor((performance.now()-started)/1000);
  el.textContent=queued||holding&&!started||mic&&!mic.ready?L('准备中…','Starting…'):started?[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':'):L('已停止','Stopped');
 }
 voiceState=sent=>{
  old.voiceState(sent);
  clearInterval(clock);
  started=sent==='start'||sent==='toggle'?performance.now():0;
  if(started)clock=setInterval(()=>{tick();if(holding&&performance.now()-started>=89000)finish()},1000);
  tick();
 };
 function finish(){
  clearTimeout(queued);queued=0;
  if(holding){holding=false;keepAlive(false);if(live)send('dictate',{phase:'release_held'})}
  if(mic)micStop(live?'':t('mic.interrupted'),true,!live);
  voiceState('stop');
 }
 cancelAll=()=>{finish();old.cancelAll()};
 addEventListener('blur',finish);
 setMode=(m,d)=>{if(mode==='dict'&&m!=='dict')finish();old.setMode(m,d)};
 keyDown=(i,el,e)=>{
  if(i===4&&micSwitch){toast(switchLabel());return}
  if(i!==4||!live||press||pad)return old.keyDown(i,el,e);
  if(mode!=='dict')setMode('dict');
  if(S?.dictate?.mode==='dual')return old.keyDown(i,el,e);
  if(store.get('phoneMic')==='1'||!['hold','dual','startstop'].includes(S?.dictate?.mode))return old.keyDown(i,el,e);
  begin(el,e,'key');press.i=4;press.r6=true;
  if(holding||queued){finish();return}
  requestStart();
 };
 release=e=>{
  if(press?.r6&&press.id===e.pointerId){
   const p=end();
   if(e.timeStamp-p.t>=T.longMs||!near(p.el,e))finish();
   return
  }
  old.release(e)
 };
 onDictate=m=>{
  // A delayed host-mic acknowledgement cannot end a Phone Mic session.
  if(mic)return;
  if(m.status==='rejected'||m.status==='timeout'){finish();toast(why(m.reason),true);return}
  const sent=m.detail?.sent;
  if(sent==='stop'&&S?.portable?.leo)nextStart=performance.now()+2050;
  if(sent==='start'&&!holding&&['hold','startstop'].includes(S?.dictate?.mode))return;
  if(sent==='toggle'&&S?.dictate?.mode==='dual'){voiceState(started?'stop':'start');return}
  if(sent)voiceState(sent);
 };
 dictView=()=>{
  const actions=[['Undo','pad.undo','rewind',t('op.undo')],['Tidy','pad.tidy','agent',L('整理','Tidy')],['Delete','del.char','del',t('key.del')],['Line','pad.lineBreak','lineBreak',L('换行','New line')]];
  return '<div id="surface"><div id="pad" class="voicePad">'+actions.map(([id,a,k,l])=>'<button class="corner" id="v'+id+'" data-corner="'+a+'">'+ico(k)+'<span>'+esc(l)+'</span></button>').join('')+
   '<i id="touchRing"></i><div class="sound6"><div class="wave6">'+Array.from({length:41},()=>'<i></i>').join('')+'</div><button id="mic6" aria-label="'+t('key.dict')+'">'+ico('mic')+'</button><b id="time6"></b><small>'+L('轻点启停 · 按住说话','Tap to toggle · Hold to talk')+'</small></div></div></div>';
 };
 document.addEventListener('pointerdown',e=>{
  const b=e.target.closest('#mic6');
  if(!b||!sheet.hidden||e.button!==0)return;
  e.stopImmediatePropagation();keyDown(4,b,e);
 },true);
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-key="4"]')&&S?.dictate?.mode==='dual')return;
  if(press||pad||e.detail!==0||!sheet.hidden||!live||!e.target.closest('#mic6,[data-key="4"]'))return;
  e.stopImmediatePropagation();
  const el=document.querySelector('[data-key="4"]');
  keyDown(4,el,e);if(press?.i===4)release({pointerId:press.id,timeStamp:e.timeStamp,clientX:el.getBoundingClientRect().left,clientY:el.getBoundingClientRect().top});
 },true);
 // M2 reuses the existing controls and their native handlers. The five categories share
 // a single frame; deep editors keep their original back and confirmation logic.
 const pathsM2=['link','sound','display','cursor','general'];
 const symbolsM2=[
  'M3 4h18v12H3zM12 16v4m-5 0h10',
  'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3',
  'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 3v18M15 7v10m3-7v4',
  'M4 7h4m4 0h8M4 17h9m4 0h3M8 5h4v4H8zM13 15h4v4h-4z',
  'M12 2l8 4v6q0 6-8 10V4zM12 2L4 6v6q0 6 8 10M9 12l2 2 4-5'
 ];
 const buttonM2=(id,title)=>'<button id="'+id+'">'+esc(title)+'</button>';
 const namesM2=()=>[L('主机与连接','Connection'),t('key.dict'),L('外观','Appearance'),L('个性化','Personalize'),L('系统','System')];
 const keyTitle=k=>({rightalt:'Right Alt',leftalt:'Left Alt',rightctrl:'Right Ctrl',leftctrl:'Left Ctrl',rightcmd:'Right ⌘',leftcmd:'Left ⌘'}[k]||k);
 let settingsId='',settingsAt=0;
 function querySettings(action='settings.read',params={}){
  const el=$('#resultM2');
  if(!live||!send(action,params)){if(el)el.textContent=t('offline');return}
  settingsAt=performance.now();settingsId=conn+'.'+seq;
  if(el)el.textContent=t('checking');
  const id=settingsId;
  setTimeout(()=>{if(id===settingsId&&el?.isConnected){el.textContent=t('noReply');settingsId=''}},5200)
 }
 function settingsAck(m){
  if(!m.final||m.id!==settingsId)return;
  settingsId='';
  const el=$('#resultM2'),area=$('#presetM2');
  if(!el)return;
  if(m.status!=='confirmed'){
   el.textContent=m.reason==='workspace_conflict'?L('配置已更改，请重新打开听写','Settings changed. Reopen Dictation.'):why(m.reason);
   return
  }
  if(!area){el.textContent=mediumLabel()+' · '+Math.round(performance.now()-settingsAt)+' ms · '+currentName();return}
  const {key,revision}=m.detail||{};
  if(!revision){el.textContent=L('快捷键由主机管理','Shortcuts managed by Host');return}
  const options=['rightalt','leftalt','rightctrl'];
  area.innerHTML=pick('preset',key,options.map(k=>[k,keyTitle(k)]));
  const caption=()=>el.textContent='host.yaml · '+keyTitle(key);
  caption();
  area.querySelectorAll('button').forEach(b=>b.onclick=()=>{
   const k=b.dataset.preset;if(k===key){caption();return}
   el.innerHTML=esc(currentName()+' · '+keyTitle(k))+' '+buttonM2('applyM2',L('写入主机','Apply to Host'))+' '+buttonM2('cancelM2',t('cancel'));
   $('#cancelM2').onclick=caption;
   $('#applyM2').onclick=()=>querySettings('settings.hold',{preset:options.indexOf(k),revision})
  })
 }
 const previousAck=onAck;
 onAck=m=>{if(pending.get(m.id)?.action.startsWith('settings.')){
   if(m.final){clearTimeout(pending.get(m.id).timer);pending.delete(m.id);settingsAck(m)}
   return
  }previousAck(m)};
 const classicAdvanced=advanced;
 function m2(cat,sub='',note=''){
  cancelScan();settingsId='';
  if(mic?.test)micStop(t('stopped'));
  const index=cat==='keys'?3:pathsM2.indexOf(cat);
  if(index<0)return classicAdvanced(cat,sub,note);
  const labels=namesM2(),deep=cat==='keys'||!!sub;
  // Construct the original page first to keep the paired transport, mic and app controls.
  classicAdvanced(cat==='display'?'general':cat,sub,note);
  const body=sheet.querySelector('article'),box=sheet.firstElementChild;
  const add=(html)=>body.insertAdjacentHTML('beforeend',html);
  const title=(label)=>'<p class="captionM2">'+esc(label)+'</p>';
  const frame=sheet.querySelector('.split');
  frame.classList.add('m2');
  const nav=frame.querySelector('nav');
  nav.innerHTML=labels.map((label,i)=>'<button data-m2="'+pathsM2[i]+'" aria-pressed="'+(i===index)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbolsM2[i]+'"/></svg><span>'+esc(label)+'</span></button>').join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>m2(b.dataset.m2));
  const head=box.querySelector('header');
  head.innerHTML=(deep?buttonM2('prefBack','‹ '+t('back')):'')+'<strong>'+esc(labels[index])+'</strong><small>'+esc(index===2||cat==='cursor'?L('手机偏好','Phone'):currentName()+' · '+(live?mediumLabel():t('offline')))+'</small>'+buttonM2('close',L('完成','Done'));
  $('#close').onclick=leavePrefs;
  if(deep)$('#prefBack').onclick=()=>m2(sub?cat:'cursor');
  const pane=document.createElement('section');frame.append(pane);pane.append(head,body);
  if(deep)return;
  if(cat==='link'){
   const hosts=$('#pickHost6'),choices=body.querySelector('.opts');
   hosts.textContent=currentName();
   body.replaceChildren(hosts,choices);
   body.insertAdjacentHTML('afterbegin',title(L('当前主机','Current host')));
   choices.insertAdjacentHTML('beforebegin',title(t('cat.link')));
   add('<div class="pair">'+buttonM2('autoM2',L('自动切换','Auto switch'))+buttonM2('pingM2',L('检测连接','Check link'))+'</div><p id="resultM2" role="status"></p>');
   const update=()=>{
    const on=autoSwitchM2();
    $('#autoM2').classList.toggle('on',on);$('#autoM2').setAttribute('aria-pressed',on);
    $('#autoM2').textContent=L('自动切换','Auto switch')+' · '+(on?L('开','On'):L('关','Off'));
    $('#resultM2').textContent=on?L('USB-C 优先，断开切 BLE · Wi-Fi 仅手动','USB-C → BLE · Wi-Fi manual only'):L('仅重连当前通道','Retry current transport only')
   };
   update();refreshRoute();
   if(!live){
    $('#pingM2').disabled=true;
    $('#close').onclick=()=>hosts6(()=>m2('link'));
    $('#close').textContent=t('back');
    nav.querySelectorAll('button').forEach(b=>b.disabled=b.dataset.m2!=='link')
   }
   $('#autoM2').onclick=()=>{store.set('autoTransport',autoSwitchM2()?'0':'1');update();watchCable()};
   $('#pingM2').onclick=()=>querySettings()
  }else if(cat==='sound'){
   $('#hostMic').textContent=currentName();
   $('#hostMic').onclick=selectHostMic;
   body.insertAdjacentHTML('afterbegin',title(L('采音设备','Microphone')));
   const noteEl=$('#micInfo'),test=$('#micTest');
   if(S?.dictate?.mode==='dual'||S?.portable?.leo){
    add(title(S?.portable?.leo?'Typeless':L('按住说话','Hold to talk'))+'<div id="presetM2"></div><p id="resultM2" role="status"></p>');
    querySettings()
   }
   body.append(test,noteEl)
  }else if(cat==='display'){
   body.innerHTML=title(L('主题','Theme'))+themes()+title(L('语言','Language'))+langRow('lang',lang);
   for(const [selector,handler] of Object.entries(lookBind(()=>m2('display'))))body.querySelectorAll(selector).forEach(b=>b.onclick=()=>handler(b))
  }else if(cat==='cursor'){
   add(buttonM2('keysM2',t('cat.keys')+'　›')+buttonM2('pinsM2',t('pins.title')+'　›'));
   $('#keysM2').onclick=()=>m2('keys');$('#pinsM2').onclick=()=>laneSettings()
  }else{
   body.querySelector('.langs')?.remove();body.querySelector('.opts')?.remove();
   add(buttonM2('diagM2',L('连接诊断','Check connection'))+'<p id="resultM2" role="status"></p>');
   $('#diagM2').onclick=()=>querySettings()
  }
 }
 advanced=m2;
 sheetSettings=()=>{armed='';m2($('#phoneMic')?'sound':'link')};
})();

// The existing /r6 route stays unchanged. /r6/ shares its origin, cache and pairing.
if(location.pathname==='/r6/')(()=>{
 const originalView=recallView,originalRender=render;
 const offsets=new Map(),lastMove=new WeakMap(),active=new Map();
 const L=(cn,en)=>lang.startsWith('zh')?cn:en;
 const symbols=['M12 2v20M2 12h20M5 5l14 14M5 19L19 5M8 3l8 18M3 16l18-8M3 8l18 8M8 21l8-18','M4 6l6 6-6 6m8 0h8M2 2h20v20H2z','M4 7h16M9 7L6 19m10-12v9q0 4 4 2','M3 4h8a8 8 0 1 1 0 16H3zm5 5h4a3 3 0 1 1 0 6H8'];
 const flap=n=>'<span class="c11-flap">'+n+'</span>';
 const key=el=>[el.dataset.cli,el.dataset.act,el.dataset.place,el.dataset.no].join('/');
 let deferred=false,timer,coast=0,session,layout='',changedAt=0;
 function row(x,index){
  if(!x)return '<div></div>';
  const c=x.cli,id=esc(c),title=esc(nick(c)),w=S.desktops?.[c],has=w?.count&&!w.reason;
  const cli=seatList(x),queue=x.queue,exited=x.places.filter(p=>!p.live),next=cli.findIndex(p=>p&&p.id===queue[0]);
  const btn=(act,cls,body,attrs='')=>'<button class="cell '+cls+'" data-act="'+act+'" data-cli="'+id+'" data-lane="'+index+'" '+attrs+'>'+body+'</button>';
  const j=[...FIXED,'dsh-tui'].indexOf(c);
  const logo=j<0?ico('robot'):'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[j]+'"/></svg>';
  const label=x.missing?t('unavailable'):has?'Desktop':exited.length?t('restore')+' '+exited.length:t('new.plus');
  const desktop=btn(has?'desktop.open':'fallback','c11-desk'+(has?'':' off')+(w?.active?' cur':''),'<span class="c11-id">'+logo+'<b>'+title+'</b></span><span class="c11-win"><i>'+(has?w.count:'+')+'</i><small>'+esc(label)+'</small></span>',x.missing?'disabled':'');
  const wheel=btn('recall.next','c11-next','<small>↻ '+L('轮转','Next')+'</small>'+flap(next<0?'–':seatNum(next))+'<small>'+(x.step?x.step+'/'+x.total:'CLI '+queue.length)+'</small>',next<0?'data-no="no_place"':'');
  const cards=cli.map((p,i)=>{
   if(!p)return '';
   const here=S.recall.here===p.id;
   return btn('recall.go','c11-card'+(here?' cur':''),'<span class="c11-top">'+flap(seatNum(i))+'<small>'+esc(p.reason?why(p.reason):spot(p))+(here?'<em>'+t('here')+'</em>':'')+'</small></span><b>'+esc(p.name)+'</b>','data-place="'+esc(p.id)+'"'+(p.reason?' data-no="'+esc(p.reason)+'"':''));
  }).join('');
  const old=exited.map(p=>btn('recall.resume','c11-card old','<span class="c11-top"><small>↶ '+t('restore')+' '+esc(p.session)+'</small></span><b>'+esc(p.name)+'</b>','data-place="'+esc(p.id)+'"')).join('');
  const tail='<div class="c11-tail">'+btn('places','',t('all'))+btn('fresh','',t('new.plus'))+'</div>';
  return '<div class="c11-row'+(w?.active||cli.some(p=>p&&p.id===S.recall.here)?' on':'')+'" data-brand="'+j+'">'+desktop+'<div class="cliTrack" data-track="'+id+'">'+(x.missing?'':wheel+cards+old+tail)+'</div></div>'
 }
 recallView=()=>{
  if(!S?.recall)return originalView();
  const {fixed,pick}=lanes(),shown=pick?.cli||'';
  if(tailShown!==shown&&tailShown)tailAt=performance.now();
  tailShown=shown;
  return '<div class="c11">'+[...fixed,pick].map(row).join('')+'</div>'
 };
 const tracks=()=>Array.from(panel.querySelectorAll('.cliTrack'));
 function flush(){
  clearTimeout(timer);
  if(!deferred||active.size)return;
  const delay=coast-performance.now();
  if(delay>0)timer=setTimeout(flush,delay+10);else render()
 }
 render=()=>{
  const old=tracks();
  if(old.length&&mode==='agent'&&!allOf&&live&&conn===session&&(active.size||performance.now()<coast)){
   deferred=true;if(!active.size){clearTimeout(timer);timer=setTimeout(flush,140)}return
  }
  deferred=false;
  if(session!==conn){offsets.clear();session=conn;active.clear()}
  else old.forEach(el=>offsets.set(el.dataset.track,el.scrollLeft));
  originalRender();
  const rows=tracks();if(!rows.length)return;
  const signature=JSON.stringify(Array.from(panel.querySelectorAll('.c11 button'),key));
  if(signature!==layout){layout=signature;changedAt=performance.now()}
  for(const el of rows){
   el.scrollLeft=offsets.get(el.dataset.track)||0;
   let last=el.scrollLeft;
   el.onscroll=()=>{
    if(!el.isConnected||el.scrollLeft===last)return;
    last=el.scrollLeft;lastMove.set(el,performance.now());coast=performance.now()+135;
    for(const p of active.values())if(p.track===el)p.cancel=true;
    if(deferred)flush()
   }
  }
 };
 function choose(c,w){
  openSheet('<h1>'+esc(nick(c))+' · Desktop</h1><div class="opts">'+w.windows.map((v,i)=>'<button data-win="'+v.id+'">#'+(i+1)+'　'+esc(desk(v))+(v.active?' · '+t('here'):'')+'</button>').join('')+'</div><button id="back11">'+t('back')+'</button>',{
   '#back11':closeSheet,'[data-win]':b=>{closeSheet();if(S.desktops?.[c]?.windows?.some(v=>v.id===+b.dataset.win))send('desktop.open',{cli:c,window:+b.dataset.win})}
  })
 }
 function invoke(b,held){
  if(!live||mode!=='agent'||allOf||!sheet.hidden||!b.isConnected||press||pad)return;
  const {cli:c,act,place}=b.dataset,x=channels().find(x=>x.cli===c),w=S.desktops?.[c];
  if(!x||tailBusy(b)||place&&!x.places.some(p=>String(p.id)===place&&!p.reason&&p.live===(act==='recall.go')))return;
  focusAction++;buzz();
  if(held){
   if(act==='desktop.open'&&w?.windows?.length>1)return choose(c,w);
   if(act==='fallback'&&w&&!w.reason&&!w.count)return send('desktop.open',{cli:c},b);
   return showAll(c)
  }
  if(act==='desktop.open'){
   if(!w?.count||w.reason)return;
   const win=w.windows?.find(v=>v.active);
   return send('desktop.open',win?{cli:c,window:win.id}:{cli:c},b)
  }
  if(act==='fresh'||act==='fallback'){
   showAll(c);
   if(act==='fallback'&&$('#restoreList'))$('#restoreList').click();
   else {const add=$('#laneTools [data-act="recall.new"]');if(add)tapCell(add)}
   return
  }
  tapCell(b)
 }
 // Gesture ownership stays with the row. Never convert a pan or a braking tap into a command.
 document.addEventListener('pointerdown',e=>{
  const b=e.target.closest('.c11 button'),track=e.target.closest('.cliTrack');
  if(active.size)for(const p of active.values())p.cancel=true;
  if(!b&&!track)return;
  e.stopImmediatePropagation();
  if(!live||!sheet.hidden||e.button!==0)return;
  const braking=!!inertia;
  stopInertia();
  const blocked=braking||active.size||!e.isPrimary||!b||performance.now()-changedAt<220||performance.now()-(lastMove.get(track)||-1000)<160;
  active.set(e.pointerId,{b,track,x:e.clientX,y:e.clientY,t:e.timeStamp,lastT:e.timeStamp,lastD:0,v:0,left:track?.scrollLeft,cancel:blocked,session:conn});
  try{(b||track).setPointerCapture(e.pointerId)}catch{}
 },true);
 let inertia=0;
 function stopInertia(){cancelAnimationFrame(inertia);inertia=0}
 function glideRow(p){
  const el=p.track;
  let t=performance.now(),v=p.v;
  function step(now){
   const dt=Math.min(36,Math.max(1,now-t));t=now;
   if(!el.isConnected||active.size||Math.abs(v)<0.045){inertia=0;return}
   el.scrollLeft+=v*dt;
   if(el.scrollLeft<=0||el.scrollLeft>=el.scrollWidth-el.clientWidth-1){inertia=0;return}
   v*=Math.exp(-dt/175);inertia=requestAnimationFrame(step)
  }
  inertia=requestAnimationFrame(step)
 }
 function moved(p,e){
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(Math.hypot(dx,dy)>7)p.cancel=true;
  if(!p.track||!p.cancel||active.size>1)return;
  const d=wide?dx:dy,cross=wide?dy:dx;
  if(!p.drag&&Math.abs(d)>7&&Math.abs(d)>Math.abs(cross))p.drag=true;
  if(!p.drag)return;
  const dt=e.timeStamp-p.lastT;
  if(dt>=3&&e.type==='pointermove'){
   p.v=Math.min(2.5,Math.max(-2.5,p.v*.35+.65*(p.lastD-d)/dt));
   p.lastT=e.timeStamp;p.lastD=d
  }
  p.track.scrollLeft=p.left-d;
  lastMove.set(p.track,performance.now());coast=performance.now()+145
 }
 document.addEventListener('pointermove',e=>{const p=active.get(e.pointerId);if(p)moved(p,e)},true);
 function finish(e){
  const p=active.get(e.pointerId);if(!p)return;
  active.delete(e.pointerId);
  if(e.type==='pointerup'){
   moved(p,e);
   if(p.drag&&!active.size&&e.pointerType==='touch'&&e.timeStamp-p.lastT<68&&Math.abs(p.v)>.12)glideRow(p);
   if(!p.cancel&&p.session===conn&&p.track?.scrollLeft===p.left&&p.b?.contains(document.elementFromPoint(e.clientX,e.clientY)))invoke(p.b,e.timeStamp-p.t>=T.longMs)
  }
  flush()
 }
 for(const k of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(k,finish,true);
 document.addEventListener('click',e=>{const b=e.target.closest('.c11 button');if(b){e.stopImmediatePropagation();if(!e.detail&&!e.pointerType)invoke(b,false)}},true);
 addEventListener('blur',()=>{stopInertia();active.clear();flush()});
})();
