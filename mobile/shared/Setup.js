// Language and theme travel with the phone. Pairing and host preferences
// stay in the existing origin. No credentials, URLs or scripts cross here.
const nt9Setup=(()=>{
 const supported=typeof window.nt9DeviceLanguage==='string'&&typeof window.nt9DeviceTheme==='string';
 const themes=['mono','cool','warm'],systems={macos:'macOS',windows:'Windows',linux:'Linux'};
 const savedLang=LANGS.includes(window.nt9DeviceLanguage);
 const savedTheme=themes.includes(window.nt9DeviceTheme);
 let step=0,confirmed='',os='',again=false;
 const device={lang:window.nt9DeviceLanguage,theme:window.nt9DeviceTheme};
 if(supported){
  if(savedLang)lang=window.nt9DeviceLanguage;
  if(savedTheme)theme=window.nt9DeviceTheme;
 }
 const labels={
  guide:['Setup','设置向导','設定精靈','セットアップ','설정','Configuration','Einrichtung','Configuración','Configuração','Configurazione','Настройка'],
  language:['Language','界面语言','介面語言','言語','언어','Langue','Sprache','Idioma','Idioma','Lingua','Язык'],
  theme:['Theme','选择主题','選擇主題','テーマ','테마','Thème','Design','Tema','Tema','Tema','Тема'],
  next:['Next','下一步','下一步','次へ','다음','Suivant','Weiter','Siguiente','Seguinte','Avanti','Далее'],
  ready:['Ready','准备就绪','準備就緒','準備完了','준비 완료','Prêt','Bereit','Listo','Pronto','Pronto','Готово'],
  os:['Host system','主机系统','主機系統','ホスト OS','호스트 OS','Système hôte','Hostsystem','Sistema del host','Sistema do host','Sistema host','Система хоста']
 };
 const label=k=>labels[k][LANGS.indexOf(lang)]||labels[k][0];
 function save(key,value){
  store.set(key,value);
  if(supported&&device[key]!==value){
   device[key]=value;
   postNative(key==='lang'?'deviceLanguage':'deviceTheme',value)
  }
 }
 const btn=(id,text,primary=false)=>'<button id="'+id+'" class="'+(primary?'go':'')+'">'+esc(text)+'</button>';
 const select=(kind,id,text,active,content='')=>'<button data-setup-'+kind+'="'+id+'" aria-pressed="'+active+'" class="'+(active?'on':'')+'"'+
  (kind==='lang'?' lang="'+id+'"':'')+'>'+content+esc(text)+'</button>';
 function show(n,title,body,footer,bind){
  step=n;
  const progress=[1,2,3,4].map(i=>'<i class="'+(i<=n?'filled':'')+'"></i>').join('');
  openSheet('<section id="nt9Setup" data-step="'+n+'" aria-labelledby="setupTitle">'+
   '<header><b>NT9</b><span>'+esc(label('guide'))+'</span><span class="setupTrack" aria-hidden="true">'+progress+'</span><small>'+n+' / 4</small></header>'+
   '<h1 id="setupTitle">'+esc(title)+'</h1>'+body+
   '<footer>'+(again?btn('setupCancel',t('cancel')):'')+footer+'</footer></section>',
   {...bind,'#setupCancel':()=>{step=0;again=false;advanced('general')}});
  sheet.scrollTop=0;
 }
 function language(){
  show(1,label('language'),'<div class="setupLanguages">'+
   LANGS.map((l,i)=>select('lang',l,NATIVE[i],lang===l)).join('')+
   btn('setupNext',label('next')+'　›',true)+'</div>','',{
   '[data-setup-lang]':b=>{lang=b.dataset.setupLang;save('lang',lang);render();language()},
   '#setupNext':()=>{save('lang',lang);appearance()}
  })
 }
 function appearance(){
  show(2,label('theme'),'<div class="setupChoices">'+themes.map(id=>select('theme',id,t('theme.'+id),theme===id,
   '<span class="setupSwatch" aria-hidden="true"><i></i><i></i><i></i></span>')).join('')+'</div>',
   btn('setupBack','‹　'+t('back'))+btn('setupNext',label('next')+'　›',true),{
   '[data-setup-theme]':b=>{theme=b.dataset.setupTheme;save('theme',theme);render();appearance()},
   '#setupBack':language,'#setupNext':()=>{save('theme',theme);connection()}
  })
 }
 function connection(){
  step=3;
  if(!ident){sheetPair();return}
  if(!live){advanced('link');return}
  show(3,t('link.title'),'<p class="setupLink">'+esc(t('connectedTo',{x:hostName}))+' · '+esc(mediumLabel())+'</p>',
   btn('setupBack','‹　'+t('back'))+btn('setupLink',t('settings'))+btn('setupNext',label('next')+'　›',true),{
   '#setupBack':appearance,'#setupLink':()=>{again=false;step=0;advanced('link')},'#setupNext':ready
  })
 }
 function ready(){
  if(!live||!ident||!confirmed||confirmed!==conn)return;
  function finish(advancedSetup){
   if(!live||confirmed!==conn||!Object.hasOwn(systems,os))return;
   // The editable OS is a local preference, never an authentication hint
   // or an instruction to change the host's bindings.
   store.set('setupOS',os);store.set('setup','1');
   if(!again)mode=base='agent';
   step=0;again=false;closeSheet();
   if(advancedSetup)advanced('sound')
  }
  show(4,label('ready'),'<p class="setupLink">'+esc(t('connectedTo',{x:hostName}))+' · '+esc(mediumLabel())+'</p>'+
   '<p class="setupCaption">'+esc(label('os'))+'</p><div class="setupChoices">'+Object.entries(systems).map(([id,name])=>select('os',id,name,id===os)).join('')+'</div>',
   btn('setupAdvanced',t('settings'))+btn('setupStart',t('start')+'　›',true),{
   '[data-setup-os]':b=>{os=b.dataset.setupOs;ready()},
   '#setupAdvanced':()=>finish(true),'#setupStart':()=>finish(false)
  });
  $('#setupStart').disabled=$('#setupAdvanced').disabled=!Object.hasOwn(systems,os);
 }
 function boot(){
  if(!supported)return false;
  const prior=store.get('setup');
  if(prior==='1'||(ident&&prior!=='pending')){
   // Existing pairs upgrade in place, even on older profiles that lack
   // the setup flag. A pending profile still needs a verified ready frame.
   if(!savedLang)save('lang',lang);
   if(!savedTheme)save('theme',theme);
   store.set('setup','1');return false;
  }
  if(ident)return false;
  store.set('setup','pending');
  if(!savedLang){language();return true}
  if(!savedTheme){appearance();return true}
  step=3;return false
 }
 function authenticated(m){
  if(!supported||!live||!ident||!conn)return false;
  confirmed=conn;
  const expected=m.hostOS===undefined?(m.state?.portable?.leo?'linux':profile?.name==='mac-M4'||profile?.name==='Mac-Intel'?'macos':''):m.hostOS;
  const previous=store.get('setupOS');
  os=Object.hasOwn(systems,previous)?previous:Object.hasOwn(systems,expected)?expected:'';
  if(step===1||step===2)return true;
  if(store.get('setup')==='pending'||step>=3){ready();return true}
  return false;
 }
 function disconnected(){
  confirmed='';
  if($('#nt9Setup')&&step>=3){
   step=3;
   openSheet('<h1>'+esc(t('offline'))+'</h1>'+btn('setupLink',t('link.title')),{'#setupLink':()=>advanced('link')})
  }
 }
 function enrollment(){
  if(step!==3)return;
  const title=sheet.querySelector('.m2 header strong');
  if(title)title.textContent='3 / 4　'+t('link.title');
 }
 function system(add){
  if(!supported||!ident)return;
  const prev=store.get('setupOS');
  add(btn('setupAgain',label('guide')+(Object.hasOwn(systems,prev)?' · '+systems[prev]:'')+'　›'));
  $('#setupAgain').onclick=()=>{again=true;language()}
 }
 return {boot,save,authenticated,disconnected,enrollment,system,picking:()=>step===1||step===2};
})();
