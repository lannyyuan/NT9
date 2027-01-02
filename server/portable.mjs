import { spawn } from 'node:child_process';
import {lanInterface} from './discovery.mjs';
import {LeoRecall} from './leo-recall.mjs';
import {Magic} from './leo-magic.mjs';
import {LeoVoice} from './leo-voice.mjs';
import {Leo} from './leo.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { ROOT, DEFAULT_CONFIG, ensureStateDir } from './config.mjs';
import { Devices } from './devices.mjs';
import { Helper } from './helper.mjs';
import { Gateway } from './gateway.mjs';
import { wellFormed } from './actions.mjs';

const pad = new Set(['tap','rightClick','middle','copy','paste','enter','lineBreak','goBack','undo','dragStart','dragEnd','cursorHide','move','scroll','nav']);
// The cursor is optional. Never block, retry or replay input if it is absent.
function remoteCursor() {
  const child=spawn('/usr/bin/python3',[path.join(ROOT,'bin','leo-pointer')],{stdio:['pipe','ignore','inherit']});
  child.on('error',()=>{});
  child.stdin.on('error',()=>{});
  const send=op=>{
    if(child.stdin.writable && !child.stdin.writableNeedDrain)child.stdin.write(op);
  };
  send.close=()=>child.stdin.end();
  return send;
}
const feedback={move:'m',dragStart:'d',dragEnd:'u',tap:'c',middle:'c',rightClick:'c',scroll:'m',cursorHide:'h'};
export class PortableActions {
  constructor(helper, caps) { Object.assign(this, { helper, caps }); }
  async state() {
    return {
      agents: [], magic: [], inputV1: this.helper.up, voicePad: false,
      workspace: this.caps.step && this.helper.up ? {direct:Array(9).fill(false), step:true, count:null,current:null} : null,
      dictate: {mode:null,on:null,reason:'dictate_unset'}, autoSubmit:false,
      ...(this.leo ? await this.leo.snapshot().catch(()=>({agents:[],workspace:null})) : {}),
      ...(this.history?await this.history.state():{}),
      ...(this.magic?this.magic.info():{}),
      ...(this.voice?.ready?{phoneAudio:true,dictate:{mode:'hold',on:!!this.voice.on,reason:null}}:{}),
      portable: this.caps
    };
  }
  async run(m,stage,alive=()=>true) {
    if (!wellFormed(m)) return {status:'rejected',reason:'bad_request'};
    if(this.history&&m.action.startsWith('recall.')){
      const method={'recall.next':'next','recall.go':'go','recall.new':'launch','recall.resume':'resume'}[m.action];
      const notify=Object.assign(()=>stage?.(),{alive});
      const result=await this.history[method](m.cli||m.place,notify);
      this.leo.changed();
      return result;
    }
    this.history?.interrupt();
    if(this.leo&&/^(dictate$|magic\.|prefs\.|tile\.|browser\.|editor\.)/.test(m.action)){
      if(this.leo.dry)return {status:'rejected',reason:'dry_run'};
      if(m.action==='dictate'){
        const on=m.phase==='press';
        if(m.phase==='toggle'||!this.voice?.ready)return {status:'rejected',reason:'dictate_unset'};
        if(on&&!alive())return {status:'rejected',reason:'offline'};
        return this.dictate(m.phase,alive);
      }
      try{return await this.magic.run(m,alive)}catch{return {status:'rejected',reason:'unavailable'}}
    }
    if(this.leo && (m.action==='agent.select'||m.action.startsWith('ws.'))){
      try{
        const r=await this.leo.run(m,alive);
        if(m.action.startsWith('ws.')&&r.status==='confirmed')this.leo.changed('workspace');
        return r;
      }catch{return {status:'rejected',reason:'helper_down'}}
    }
    const { action, id, t, v, type, ...args } = m;
    if (action === 'input.key') return this.helper.call('inputKey', args);
    if (this.caps.step && ['ws.left','ws.right'].includes(action))
      return this.helper.call('step',{dir:action==='ws.left'?-1:1});
    const [group, cmd] = action.split('.');
    if (group === 'pad' && pad.has(cmd)) {
      const result=await this.helper.call(cmd,args);
      if(this.pointer && feedback[cmd] && result.status==='dispatched' && alive()){
        if(args.cursor)this.cursorOff=args.cursor==='off';
        this.pointer(this.cursorOff?'h':feedback[cmd]);
      }
      return result;
    }
    return {status:'rejected',reason:'unbound'};
  }
  async dictate(phase,alive=()=>true){
    const on=phase==='press';
    if(on){
      if(!alive())return {status:'rejected',reason:'offline'};
      const s=await this.leo.read();
      if(!s.focused){
        // Do not paste into an unrelated window. Use a local scratch buffer on an empty desktop.
        if(s.windows.some(w=>w.visible)||s.windows.some(w=>w.instance==='nt9-editor'))
          return {status:'rejected',reason:'target_changed'};
        const target=await this.magic.app(4,alive);
        if(target.status!=='confirmed')return target;
      }
      if(!alive())return {status:'rejected',reason:'offline'};
    }
    return await this.voice.set(on)?{status:'dispatched',detail:{sent:on?'start':'stop'}}:{status:'rejected',reason:'helper_down'};
  }
  async linkLost() { this.pointer?.('h'); await this.voice?.set(false);await this.helper.call('dragEnd'); }
}

export async function startPortable({dir, port=9909, live=false, leo=false, lan, tlsDir}) {
  const exe = 'nt9-input' + (process.platform==='win32'?'.exe':'');
  const bin = path.join(ROOT,'native','portable','target','release',exe);
  fs.accessSync(bin,fs.constants.X_OK);
  const helper = new Helper(bin,live?['--live']:['--dry-run']);
  const config = JSON.parse(fs.readFileSync(DEFAULT_CONFIG,'utf8'));
  let voice;
  const devices = new Devices(ensureStateDir(dir));
  try {
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Input helper timeout')),5000);
      helper.once('event',e=>{clearTimeout(timer); if(e==='up')resolve();else reject(Error('Input helper failed'));});
      helper.start();
    });
    const caps=(await helper.call('caps')).detail;
    if (!caps || (live && !caps.available)) throw Error('Live mode requires Windows or Linux X11 with XTEST. Use the existing Mac entry on macOS.');
    config.hostName='NT9 · '+caps.platform+(live?'':' · DRY RUN');
    const actions=new PortableActions(helper,caps);
    if(leo){
      actions.leo=new Leo(!live);
      await actions.leo.read();
      await actions.leo.init();
      actions.history=new LeoRecall(actions.leo,dir);
      actions.magic=new Magic(actions.leo,helper,dir,config);
      actions.prefs=actions.magic.prefs;
      if(live)actions.voice=voice=new LeoVoice();
      caps.leo=true;
      config.hostName='NT9 · Leo'+(live?'':' · DRY RUN');
      actions.recheck=async()=>true;
    }
    if(lan)lanInterface(lan);
    const tls=lan?{cert:fs.readFileSync(path.join(tlsDir,'cert.pem')),key:fs.readFileSync(path.join(tlsDir,'key.pem'))}:undefined;
    const gw=await new Gateway({settingsWrite:!!(leo&&live),config,devices,actions,tls,micBin:voice?path.join(ROOT,'bin','leo-mic'):null}).listen(port,lan);
    if(leo&&live&&process.env.XDG_RUNTIME_DIR){
      // Explicitly time-limited UAT: no key codes, modifiers, text, or window data.
      const flag=path.join(process.env.XDG_RUNTIME_DIR,'nt9-input-audit.until');
      gw.metrics={latency(){},action(kind,_slot,status,_reason,ms){
        if(kind!=='input.key')return;
        try{
          if(Number(fs.readFileSync(flag,'utf8'))>Date.now()){
            const link=gw.active?.origin===gw.usbOrigin?'usb':gw.active?.ws.transport==='ble'?'ble':'lan';
            console.log('NT9 keyboard '+link+' '+status+' '+ms+'ms');
          }
        }catch{}
      }};
    }
    if(lan)await gw.enableUSB();
    let refreshAfterBurst;
    if(leo){
      gw.on('ble_disconnect',reason=>console.log('BLE disconnect',reason));
      actions.leo.changed=kind=>{
        clearTimeout(refreshAfterBurst);
        if(kind==='workspace'&&gw.active?.ws.transport==='ble'){
          // Each workspace ACK already carries the verified desktop number.
          refreshAfterBurst=setTimeout(()=>gw.refresh(),280);
        }else gw.refresh();
      };
      actions.history.on('change',actions.leo.changed);
    }
    if(leo&&live)actions.pointer=remoteCursor();
    helper.on('event',()=>gw.refresh());
    return {gw,devices,helper,async close(){clearTimeout(refreshAfterBurst);try{await gw.close();}finally{actions.pointer?.close?.();actions.leo?.stopWorker();actions.history?.stop();voice?.close();helper.stop();}}};
  } catch(e) { voice?.close();helper.stop(); throw e; }
}
