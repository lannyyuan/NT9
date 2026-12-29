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
 const currentName=()=>hostName||location.host;
 const usbPort=Number(document.querySelector('meta[name=nt9-usb]')?.content);
 const usbURL=usbPort?'http://localhost:'+usbPort:null;
 const originalChoose=choose;
 choose=(id,...args)=>{
  const url=id==='wifi'?wifiURL:id==='usb'?usbURL:null;
  if(url&&url!==location.origin){store.set('preferBLE','0');detach();location.assign(url+'/r6');return}
  return originalChoose(id,...args);
 };
 // The base page captured choose via a closure. Keep the transport and the R6 route together.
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
   if(localHost&&wifiURL)entries.push([wifiURL,currentName(),'Wi-Fi · '+new URL(wifiURL).host]);
   for(const h of hosts)entries.push([h.origin,h.name,(stale?L('上次发现','Recent'):'Wi-Fi')+' · '+new URL(h.origin).host]);
   prefsOpen(prefTitle('Host',true)+'<div class="list6" id="hosts6">'+entries.map(([origin,label,detail],i)=>
    '<button data-host6="'+i+'"'+(i?'':' aria-current="true"')+'><span>'+esc(label)+'</span><small>'+esc(detail)+'</small>'+(i?' ›':'')+'</button>').join('')+
    '<button id="refresh6"><span>↻ '+L('刷新','Refresh')+'</span><small>'+esc(note)+'</small></button></div>',{
     '#prefBack':back,'#close':leavePrefs,'#refresh6':()=>hosts6(back),
     '[data-host6]':b=>{
      const i=Number(b.dataset.host6);
      if(!i){leavePrefs();return}
      store.set('preferBLE','0');detach();location.assign(entries[i][0]+'/r6');
     }
    });
  };
  const can=live&&medium!=='ble'&&ws?.readyState===1;
  draw(can?L('搜索局域网…','Searching LAN…'):t('offline'),true);
  if(!can)return;
  const list=$('#hosts6'),socket=ws;
  const done=e=>{
   let m;try{m=JSON.parse(e.data)}catch{return}
   if(m.type!=='hosts'||!Array.isArray(m.hosts))return;
   cancelScan();
   hosts=m.hosts.filter(validPeer);store.set('hosts6',JSON.stringify(hosts));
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
  el.textContent=queued||holding&&!started?L('准备中…','Starting…'):started?[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':'):L('已停止','Stopped');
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
  if(mic)micStop();
  voiceState('stop');
 }
 cancelAll=()=>{finish();old.cancelAll()};
 addEventListener('blur',finish);
 setMode=(m,d)=>{if(mode==='dict'&&m!=='dict')finish();old.setMode(m,d)};
 keyDown=(i,el,e)=>{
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
 sheetSettings=()=>{
  const rows=[
   [L('主题','Theme'),t('theme.'+theme),()=>appearance(true)],
   [L('语言','Language'),NATIVE[LANGS.indexOf(lang)],()=>appearance(false)],
   [t('cat.link'),live?mediumLabel():t('offline'),()=>advanced('link')],
   ['Host',currentName(),()=>hosts6(sheetSettings)],
   [t('key.dict'),store.get('phoneMic')==='1'?t('phone'):hostName,()=>advanced('sound')],
   [L('个性化','Personalize'),t('cat.cursor')+' · '+t('cat.keys'),()=>advanced('cursor')],
   [t('adv'),t('cat.general'),()=>advanced('general')]
  ];
  prefsOpen('<header><strong>'+t('settings')+'</strong><button id="close">'+L('完成','Done')+'</button></header><div class="list6">'+rows.map(([k,v],i)=>'<button data-row="'+i+'"><span>'+esc(k)+'</span><small>'+esc(v)+'</small> ›</button>').join('')+'</div>',{
   '#close':leavePrefs,'[data-row]':b=>rows[b.dataset.row][2]()});
 };
 function appearance(color){
  const original={theme,lang};
  function draw(){
   prefsOpen('<header><button id="undo6">'+t('cancel')+'</button><strong>'+t('settings')+'</strong><button id="done6">'+L('完成','Done')+'</button></header>'+(color?themes():langRow('lang',lang)),{
    '#undo6':()=>{theme=original.theme;lang=original.lang;delete langAt.lang;render();sheetSettings()},
    '#done6':()=>{store.set('lang',lang);store.set('theme',theme);sheetSettings()},
    '[data-theme]':b=>{theme=b.dataset.theme;render();draw()},...langBind(draw,'lang',v=>{lang=v;render()})});
  }
  draw()
 }
})();
