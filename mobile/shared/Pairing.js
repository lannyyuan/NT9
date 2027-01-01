// A nearby request is explicit, goes over BLE only and still needs host approval.
let leoPrompted=false;
const intelCable=android&&profile?.usbSlot===5;
const cableAndroid=intelCable||(android&&profile?.ble==='NT9 Leo');
window.nt9LeoCable=()=>{
 if(!cableAndroid||!localHost||paused||leaving||ident||ws||!$('#code')||$('#code').value)return;
 leoPrompted=false;sheetPair();
};
let enrollmentRoute=nativeManual?'wifi':'ble', enrollmentMessage='';
const nativeText=(zh,en)=>lang.startsWith('zh')?zh:en;
function nativeEnrollment(body,nav,hosts,options){
 let cableOffer=false;
 const failure=enrollmentMessage;
 const prompt=nativeText('手动配对 · 4 位数字','Manual pairing · 4 digits');
 const back=$('#close');
 back.hidden=!window.nt9FallbackSlot;
 back.textContent=t('back');
 back.onclick=()=>returnToHost(true);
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
 let manual=false;
 const reveal=document.createElement('button');
 reveal.id='manualPair';reveal.type='button';reveal.className='tile';
 reveal.style.cssText='margin-top:8px;min-height:36px;padding:6px 12px;font-size:14px';
 reveal.onclick=()=>{manual=!manual;field.value='';if(!manual)select('ble');else{update();field.focus()}};
 function update(){
  const nearby=enrollmentRoute==='ble'&&!field.value;
  reveal.hidden=android;
  reveal.setAttribute('aria-expanded',String(manual));
  reveal.textContent=manual?nativeText('返回免输入配对','Back to approval'):nativeText('手动配对…','Manual pairing…');
  field.hidden=(!android&&!manual)||!!(cableOffer&&enrollmentRoute==='usb'&&!field.value);
  field.style.display=field.hidden?'none':'';
  if(cableOffer&&enrollmentRoute==='usb'&&!field.value){
   go.textContent=nativeText('请求确认','Request approval');
   note.textContent=intelCable?nativeText('请在 Mac Intel 上确认一次，USB、蓝牙和 Wi-Fi 共用授权。','Confirm once on Mac Intel for USB, Bluetooth and Wi-Fi.'):nativeText('请在 Leo 上核对并确认，三种连接共用一次授权。','Confirm once on Leo for USB, Bluetooth and Wi-Fi.');
   return
  }
  if(!android&&!manual){
   go.textContent=nativeText('通过蓝牙请求配对','Request Bluetooth pairing');
   note.textContent=enrollmentRoute==='wifi'?nativeText('先通过蓝牙配对一次，再选 Wi-Fi。也可展开手动配对。','Pair once over Bluetooth, then select Wi-Fi. Manual pairing is also available.'):nativeText('打开主机的 NT9 配对窗口，核对数字并在主机上允许。','Open NT9 Pair on the host. Check the numbers and approve there.');
   return;
  }
  go.textContent=nearby&&!manual?nativeText('蓝牙配对 · 免输入','Pair via Bluetooth'):t('pair.go');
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
  if(intelCable&&b.dataset.path==='wifi'){note.textContent=nativeText('请先通过 USB 授权。','Approve over USB first.');return}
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
   cableOffer=cableAndroid&&r.headers.get('x-nt9-enroll')===(intelCable?'intel-v1':'leo-v1');
   if(!chosen&&!field.value&&!go.disabled){
    if(!failure||enrollmentRoute==='usb')select('usb');
    if(failure)note.textContent=failure;
    if(cableOffer&&!failure&&!leoPrompted&&!paused&&!leaving&&!ws&&!ident&&go.isConnected){
     leoPrompted=true;go.click()
    }
   }
  }).catch(()=>{});
 }
 select(enrollmentRoute);
 if(enrollmentMessage)note.textContent=enrollmentMessage;
 enrollmentMessage='';
 const row=document.createElement('div');row.className='pair';
 row.append(field,go);body.append(note,row);if(!android)body.append(reveal);
 field.oninput=update;
 go.onclick=()=>{
  if(paused||leaving||ident||go.disabled)return;
  chosen=true;
  if(!android&&!manual)select('ble');
  const raw=field.value;
  if(!android&&manual&&!/^[0-9]{4}$/.test(raw)){note.textContent=t('pair.length');field.focus();return}
  const nearby=(enrollmentRoute==='ble'||(cableOffer&&enrollmentRoute==='usb'))&&raw==='';
  if(cableOffer&&enrollmentRoute==='usb')leoPrompted=true;
  if(!nearby&&!/^[0-9]{4}$/.test(raw)){note.textContent=t('pair.length');field.focus();return}
  go.disabled=true;field.blur();
  note.textContent=t('connecting');
  medium=enrollmentRoute;
  if(medium==='ble')btDevice=peer('');
  startPair(raw,nearby).catch(()=>{if(!paused&&!leaving&&!ident&&(cableAndroid||!returnToHost()))sheetPair(t('pair.failed'))});
 };
 field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go.click()}};
}
sheetPair=(msg='')=>{enrollmentMessage=msg;advanced('link')};
function nativePair(){if(!$('#code')||$('#go')?.disabled)sheetPair()};
sheetCheck=n=>{
 openSheet('<h1>'+esc(profile.name)+'</h1><p>'+(cableAndroid&&medium==='usb'?(intelCable?nativeText('核对下方数字，在 Mac Intel 上允许连接。','Match the digits and approve on Mac Intel.'):nativeText('请核对 Leo 上的数字，允许 USB、蓝牙和 Wi-Fi。','Match these digits on Leo to allow USB, Bluetooth and Wi-Fi.')):nativeText('核对下方数字，一致时在主机上允许连接。','If the numbers match, approve on the host.'))+'</p><div id="check">'+esc(n)+'</div><button id="cancelPair">'+t('back')+'</button>',{
  '#cancelPair':()=>{if(cableAndroid||!returnToHost()){++bleAttempt;detach();sheetPair()}}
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
  '#btCancel':()=>{if(cableAndroid||!returnToHost()){++bleAttempt;detach();if(ident)sheetSettings();else sheetPair()}}
 });
};
