import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {spawn,execFile} from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';
import {hostKeys,pulses} from './host-keys.mjs';
import {ROOT} from './config.mjs';
const exec=promisify(execFile);
async function recording(){
 const {stdout}=await exec('pactl',['-f','json','list','source-outputs'],{timeout:800,env:{...process.env,LC_ALL:'C'}});
 return JSON.parse(stdout).some(x=>x.properties?.['application.process.binary']==='typeless'&&!x.corked);
}
export class LeoVoice {
  constructor(){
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
      const current=await recording();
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
        if(await recording()===on){ok=true;this.on=on;break}
      }
      clearTimeout(this.timer);
      if(!ok&&on)this.on=await recording();
      if(this.on)this.timer=setTimeout(()=>this.set(false),90000);
      return ok;
    }).catch(()=>false);
  }
  close(){clearTimeout(this.timer);this.proc.stdin.end()}
}
