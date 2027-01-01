// Runs in the bundled main frame at document end. Keep R6's Opus packetizer,
// host route probe and explicit start/stop. No native recording or transcription.
(() => {
  const formats = {
    ble: {bitrate:6800, opus:{frameDuration:60000}},
    usb: {bitrate:24000, opus:{frameDuration:20000}},
    wifi: {bitrate:24000, opus:{frameDuration:20000}}
  };
  const supported = new Set();
  const available = () => supported.has(medium) && (!S?.portable || S.phoneAudio);
  function update() {
    if(micSwitch){syncMicSwitch();return}
    const enabled = available();
    // Keep the selected source on a slow probe or route change. Never silently use the host mic.
    for (const id of ['setupPhone','phoneMic','micTest']) {
      const button = document.getElementById(id);
      if (button) button.disabled = !live || !enabled;
    }
    if (!enabled && !supported.has(medium)) {
      const info = document.getElementById('micInfo');
      const msg = lang.startsWith('zh') ? '此设备无法发送 Opus 音频，请使用主机麦克风。'
        : 'Phone Opus audio unavailable. Use the host microphone.';
      if (info && info.textContent !== msg) info.textContent = msg;
    }
  }
  // Check both transport formats before a user gesture. Awaiting a probe in
  // micStart would risk losing WebKit's activation for getUserMedia.
  const probe = async ([route, format]) => {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioData ||
        !window.AudioContext || !window.AudioEncoder?.isConfigSupported) return;
    try {
      const result = await AudioEncoder.isConfigSupported({
        codec:'opus', sampleRate:48000, numberOfChannels:1, bitrateMode:'constant', ...format
      });
      if (result.supported) supported.add(route);
    } catch { /* host mic remains available */ }
  };
  const welcome = sheetWelcome;
  sheetWelcome = phone => welcome(available() ? phone : false);
  const trace = name => { if (typeof postNative!=='function')return;
    if(typeof android!=='undefined'&&android){
      if(['phone-start','stop','failed'].includes(name))postNative('micActive',name==='phone-start'?'1':'0');
    }else postNative('micStage',name) };
  let gotFrames=false,gotSignal=false;
  const reply=micReply;
  micReply=x=>{
    if(!micAccepts(x))return reply(x);
    if(mic.ready && x.event==='level'){
      if(!gotFrames){gotFrames=true;trace('level')}
      if(!gotSignal && x.peak>0){gotSignal=true;trace('signal')}
    }else if(['ready','busy','driver','timeout','error','capture'].includes(x.event))trace(x.event);
    return reply(x);
  };
  const stop=micStop;
  micStop=(...args)=>{
    if(mic)trace(args[0]===t('mic.failed')?'failed':'stop');
    return stop(...args);
  };
  const start = micStart;
  micStart = test => {
    if(micSwitch||mic||!live||document.hidden)return;
    gotFrames=gotSignal=false;
    if (available()){trace('phone-start');return start(test)}
    trace('unsupported');
    update();
    micNote(t('mic.needOpus'));
  };
  Promise.all(Object.entries(formats).map(probe)).then(() => {
    update();
    new MutationObserver(update).observe(sheet, {childList:true,subtree:true});
  });
})();
