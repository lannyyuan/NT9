// A nearby request is explicit, goes over BLE only and still needs host approval.
let enrollmentRoute=nativeManual?'wifi':'ble', enrollmentMessage='';
const nativeText=(zh,en)=>lang.startsWith('zh')?zh:en;
function nativeEnrollment(body,nav,hosts,options){
 const prompt=nativeText('手动配对 · 4 位数字','Manual pairing · 4 digits');
 const back=$('#close');
 back.hidden=!window.nt9FallbackSlot;
 back.textContent=t('back');
 back.onclick=()=>returnToHost();
 nav.querySelectorAll('button').forEach(b=>{
  b.disabled=!['link','display'].includes(b.dataset.m2);
 });
 body.replaceChildren(hosts,options);
 const note=document.createElement('p');
 note.id='pairNote';note.setAttribute('role','status');
 const field=document.createElement('input');
 field.id='code';field.type='text';field.inputMode='numeric';field.maxLength=4;
 field.placeholder=prompt;field.pattern='[0-9]{4}';field.autocomplete='off';
 field.setAttribute('aria-label',prompt);field.setAttribute('enterkeyhint','go');
 const go=document.createElement('button');
 go.className='go';go.id='go';
 function update(){
  const nearby=enrollmentRoute==='ble'&&!field.value;
  go.textContent=nearby?nativeText('蓝牙配对 · 免输入','Pair via Bluetooth'):t('pair.go');
  note.textContent=nearby?nativeText('请在主机上打开配对窗口，然后点下方按钮。','Open the pairing window on the host, then tap below.'):
   enrollmentRoute==='wifi'?nativeText('手动 Wi-Fi · 输入主机上的 4 位数字','Manual Wi-Fi · Enter the 4 digits on your host'):t('pair.length');
 }
 const select=route=>{
  enrollmentRoute=medium=route;
  for(const b of options.querySelectorAll('button')){
   b.classList.toggle('on',b.dataset.path===route);
   b.setAttribute('aria-pressed',String(b.dataset.path===route));
  }
  update();
 };
 let chosen=false;
 for(const b of options.querySelectorAll('button'))b.onclick=()=>{
  chosen=true;
  if(b.dataset.path==='wifi'&&localHost)return nativeHost(wifiURL,'select');
  if(b.dataset.path==='usb'&&!localHost)return nativeHost('http://localhost:'+profile.port,'usb');
  select(b.dataset.path)
 };
 if(localHost){
  const usb=options.querySelector('[data-path=usb]');
  usb.disabled=true;
  fetch('/nt9-link',{method:'HEAD',redirect:'error',cache:'no-store'}).then(r=>{
   if(!r.ok||!r.headers.get('x-nt9-link')||!usb.isConnected)return;
   usb.disabled=false;
   if(!chosen&&!field.value&&!go.disabled)select('usb');
  }).catch(()=>{});
 }
 select(enrollmentRoute);
 if(enrollmentMessage)note.textContent=enrollmentMessage;
 enrollmentMessage='';
 const row=document.createElement('div');row.className='pair';
 row.append(field,go);body.append(note,row);
 field.oninput=update;
 go.onclick=()=>{
  if(paused||leaving||ident||go.disabled)return;
  chosen=true;
  const raw=field.value;
  const nearby=enrollmentRoute==='ble'&&raw==='';
  if(!nearby&&!/^[0-9]{4}$/.test(raw)){note.textContent=t('pair.length');field.focus();return}
  go.disabled=true;field.blur();
  note.textContent=t('connecting');
  medium=enrollmentRoute;
  if(medium==='ble')btDevice=peer('');
  startPair(raw,nearby).catch(()=>{if(!paused&&!leaving&&!ident&&!returnToHost())sheetPair(t('pair.failed'))});
 };
 field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go.click()}};
}
sheetPair=(msg='')=>{enrollmentMessage=msg;advanced('link')};
function nativePair(){if(!$('#code')||$('#go')?.disabled)sheetPair()};
sheetCheck=n=>{
 openSheet('<h1>'+esc(profile.name)+'</h1><p>'+nativeText('核对下方数字，一致时在主机上允许连接。','If the numbers match, approve on the host.')+'</p><div id="check">'+esc(n)+'</div><button id="cancelPair">'+t('back')+'</button>',{
  '#cancelPair':()=>{if(!returnToHost()){++bleAttempt;detach();sheetPair()}}
 });
};
// Keep an established screen in place, including an open settings pane.
// Never re-arm a held action or the microphone on reconnect.
bluetoothProgress=w=>{
 if(ident&&knownPeer(w)){
  w.silent=!!S;
  w.timeout=setTimeout(()=>{if(ws===w&&!live)w.close()},18000);
  return;
 }
 w.timeout=setTimeout(()=>{if(ws===w&&!live)w.close()},75000);
 openSheet('<h1>'+esc(profile.name)+'</h1><p id="btHint" role="status">'+nativeText('正在连接蓝牙。如系统显示数字，请在两端核对后确认。','Connecting via Bluetooth. If prompted, compare the numbers on both devices.')+'</p><button id="btCancel">'+t('back')+'</button>',{
  '#btCancel':()=>{if(!returnToHost()){++bleAttempt;detach();if(ident)sheetSettings();else sheetPair()}}
 });
};
