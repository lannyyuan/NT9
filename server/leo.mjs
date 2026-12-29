import {fileURLToPath} from 'node:url';
import {discover} from './leo-sessions.mjs';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as sleep} from 'node:timers/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exec=promisify(execFile);
const ctl=async (...args)=>(await exec('/opt/ana/bin/neodwmctl',args.map(String),{timeout:900})).stdout;
const reject=reason=>({status:'rejected',reason});
const mask=n=>1<<(n-1);
const valid=n=>Number.isInteger(n)&&n>=1&&n<=9;
const names=[['claude','Claude Code'],['codex','Codex'],['pi','Pi'],['dsh-tui','DSH']];
const find=id=>[path.join(os.homedir(),'.local/bin',id),'/usr/bin/'+id].find(p=>{
 try{fs.accessSync(p,fs.constants.X_OK);return true}catch{return false}
});
const keyHelper='/opt/ana/bin/neodwm-focus-key';
export async function focusWindow(win){
  const row=JSON.parse(await ctl('sda')).entries.find(w=>w.win===win&&/^W[1-9]\.A[1-9]\d*$/.test(w.addr));
  if(!row)throw Error('No numbered SDA target');
  const key=JSON.parse(await ctl('config')).keys.find(k=>k.cmd.cmd==='focus_stack'&&k.cmd.dir===1);
  const visited=new Set();
  for(let n=0;n<32;n++){
    const s=JSON.parse(await ctl('state')).state;
    if(!s.windows.some(w=>w.win===win&&w.visible)||visited.has(s.focused))break;
    if(s.focused===win){
      const {stdout}=await exec('/usr/bin/xprop',['-root','_NET_ACTIVE_WINDOW']);
      if(Number(stdout.match(/0x[0-9a-f]+/i)?.[0])===win)return;
      break;
    }
    visited.add(s.focused);
    await exec(keyHelper,[key.chord],{timeout:1200});
    await sleep(110);
  }
  throw Error('Window not active');
}
export class Leo {
  constructor(dry){
    this.dry=dry;
    this.apps=names.map(([id,name],i)=>({slot:i+1,id,name,bin:find(id),instance:'nt9-'+id}));
  }
  async init(){
    this.apps.push(...await discover(this.apps));
  }
  async read(){
    const {state:s}=JSON.parse(await ctl('state'));
    if(!s||!Array.isArray(s.windows)||!Number.isInteger(s.view))throw Error('NeoDWM unavailable');
    return s;
  }
  window(s,a){return s.windows.find(w=>(a.external?w.win===a.external:w.instance===a.instance)&&w.class==='St')}
  async snapshot(){
    const s=await this.read();
    const agents=this.apps.map(a=>{
      const w=this.window(s,a);
      return {slot:a.slot,name:a.name,kind:'cli',icon:'agent',enabled:!!(w||a.bin),
        reason:w||a.bin?null:'cli_missing',target:w?'WS '+(1+Math.log2(w.tags&-w.tags)):a.cwd?path.basename(a.cwd):'',
        do:w?'activate':a.session?'resume':'launch',session:a.session?.slice(-8)};
    });
    return {agents,workspace:{counts:Array.from({length:9},(_,i)=>s.windows.filter(w=>w.tags & (1<<i)).length),count:9,current:s.curtag,direct:Array(9).fill(true),step:true}};
  }
  stopWorker(){
    const child=this.keyWorker;
    this.keyWorker=null;
    child?.kill();
  }
  async desktopKey(n){
    if(this.keyPending||!valid(n))return false;
    let child=this.keyWorker;
    if(!child){
      child=this.keyWorker=spawn(fileURLToPath(new URL('../bin/leo-workspace',import.meta.url)),[],{stdio:['pipe','pipe','ignore']});
      const lost=()=>{
        if(this.keyWorker===child)this.stopWorker();
        if(this.keyPending?.child===child)this.keyPending.done(false);
      };
      child.once('error',lost).once('exit',lost);
      child.stdin.on('error',lost);
      let line='';
      child.stdout.on('data',chunk=>{
        line+=chunk;
        if(line.includes('\n')){
          if(this.keyPending?.child===child)this.keyPending.done(line==='ok\n');
          line='';
        }
      });
    }
    return new Promise(resolve=>{
      const done=ok=>{clearTimeout(timeout);this.keyPending=null;resolve(ok)};
      const timeout=setTimeout(()=>{this.stopWorker();done(false)},1500);
      this.keyPending={child,done};
      child.stdin.write(n+'\n');
    });
  }
  async switchTo(s,n){
    if(!valid(n))return false;
    if(s.view===mask(n))return true;
    if(!await this.desktopKey(n))return false;
    // Check the actual DWM view immediately. Allow slow X11 commits to settle.
    for(const delay of [0,10,20,30,35]){
      if(delay)await sleep(delay);
      if((await this.read()).view===mask(n))break;
      if(delay===35)return false;
    }
    this.previous=valid(s.curtag)?s.curtag:null;
    return true;
  }
  async run(m,alive,selected,launch=true){
    if(this.dry)return reject('dry_run');
    const s=await this.read();
    if(!alive())return reject('superseded');
    if(m.action==='agent.select'){
      const a=selected||this.apps.find(x=>x.slot===m.slot);
      if(!a)return reject('unbound');
      let w=this.window(s,a);
      if(!w){
        if(!launch)return reject('place_exited');
        if(!a.bin)return reject('cli_missing');
        const argv=a.session?['/usr/bin/tmux','-L','nt9-leo','new-session','-A','-s',a.instance,a.bin,...a.args]:[a.bin];
        const child=spawn('/opt/ana/bin/neo-st',['-n',a.instance,'-t',a.name,'-e',...argv],
          {cwd:a.cwd||path.join(os.homedir(),'work'),stdio:'ignore',detached:true});
        let failed=false;
        child.on('error',()=>{failed=true});
        child.unref();
        for(let i=0;i<40&&!w&&!failed&&alive();i++){
          await sleep(50);
          w=this.window(await this.read(),a);
        }
        if(!w)return reject('window_missing');
      }
      if(!w.visible&&!(await this.switchTo(s,1+Math.log2(w.tags&-w.tags))))return reject('no_space');
      if(!alive()||this.window(await this.read(),a)?.win!==w.win)return reject('target_changed');
      await focusWindow(w.win);
      const after=await this.read();
      if(after.focused!==w.win||!this.window(after,a)?.visible)return reject('window_unverified');
      return {status:'confirmed',detail:{desktop:after.curtag}};
    }
    const n=m.action==='ws.goto'?m.slot:m.action==='ws.back'?this.previous:
      m.action==='ws.left'?s.curtag-1:m.action==='ws.right'?s.curtag+1:null;
    return await this.switchTo(s,n)?{status:'confirmed',detail:{desktop:n}}:reject('no_space');
  }
}
