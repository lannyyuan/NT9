import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {spawn,execFile,execFileSync} from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';
import {hostKeys,pulses} from './host-keys.mjs';
import {ROOT} from './config.mjs';
const exec=promisify(execFile);
const provider=ROOT+'/bin/nt9-dictation';
async function recording(binary){
 const {stdout}=await exec('pactl',['-f','json','list','source-outputs'],{timeout:800,env:{...process.env,LC_ALL:'C'}});
 return JSON.parse(stdout).some(x=>x.properties?.['application.process.binary']===binary&&!x.corked);
}
export class LeoVoice {
  constructor(){
    try{
      this.binary=execFileSync(provider,['config'],{timeout:1500,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
    }catch{console.warn('NT9 dictation invalid configuration');this.binary=''}
    const keys=hostKeys('leo');
    this.shortcut=()=>keys({hotkey:'rightalt'}).hotkey;
    this.shortcut();
    this.proc=spawn(ROOT+'/bin/nt9-voice',[],{stdio:['pipe','pipe','ignore']});
    this.proc.stdin.on('error',()=>{});
    const down=()=>{this.ready=false;this.pending?.(false)};
    this.proc.on('exit',down).on('error',down);
    readline.createInterface({input:this.proc.stdout}).on('line',line=>{
      if(/^\/dev\/input\/event\d+$/.test(line)){
        this.dev=line;
        try{fs.accessSync(line,fs.constants.R_OK);this.ready=true}catch{this.ready=false}
      }else this.pending?.(line==='ok');
    });
    this.queue=Promise.resolve();
  }
  set(on){
    return this.queue=this.queue.then(async()=>{
      if(!this.ready)return false;
      if(!this.on&&!on)return true;
      if(on){
        if(!this.binary)return false;
        try{
          const {stdout}=await exec(provider,['status'],{timeout:1200});
          const currentApp=JSON.parse(stdout);
          if(currentApp.state!=='running'||currentApp.audio_binary!==this.binary)return false;
          console.log('NT9 dictation app-running');
        }catch{console.warn('NT9 dictation app-unavailable');return false}
      }
      const current=await recording(this.binary);
      if(on&&current)return !!this.on;
      if(!on&&!current){this.on=false;clearTimeout(this.timer);return true}
      const pulse=()=>new Promise(resolve=>{
        const timer=setTimeout(()=>{this.proc.stdin.end();this.ready=false;resolve(false)},900);
        this.pending=value=>{clearTimeout(timer);this.pending=null;resolve(value)};
        if(on)this.bound=this.shortcut();
        this.proc.stdin.write(pulses.get(this.bound||this.shortcut()));
      });
      if(!await pulse())return false;
      this.on=true;
      let ok=false;
      for(let i=0;i<12;i++){
        await wait(100);
        if(await recording(this.binary)===on){ok=true;this.on=on;break}
      }
      clearTimeout(this.timer);
      if(!ok&&on)this.on=await recording(this.binary);
      if(this.on)this.timer=setTimeout(()=>this.set(false),90000);
      console.log('NT9 dictation '+(on?'capture-start':'capture-stop')+' '+(ok?'confirmed':'unconfirmed'));
      return ok;
    }).catch(()=>false);
  }
  close(){clearTimeout(this.timer);this.proc.stdin.end()}
}
