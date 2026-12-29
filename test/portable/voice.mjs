import {startPortable} from '../../server/portable.mjs';
import {Phone} from '../client.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
import {execFileSync,execFile} from 'node:child_process';
import fs from 'node:fs';
const dir=fs.mkdtempSync('/tmp/nt9-voice-');
const h=await startPortable({port:0,dir,live:true,leo:true});
let beat;
try{
 const p=new Phone(h.gw);
 const id=await p.pair(h.gw,h.devices.newCode());
 await p.auth(id);
 const act=async(action,args)=>{const r=await p.do(action,args);console.log(action,r.status,r.reason)};
 await sleep(4200);
 const s=await h.gw.actions.leo.read();
 if(!s.windows.some(w=>w.focused&&w.instance==='nt9-editor'))throw Error('focus');
 await act('magic.trigger',{slot:4});
 await act('magic.trigger',{slot:6,lang:'en'});
 await act('magic.submit',{slot:10,lang:'zh-CN'});
 await act('prefs.tile',{choice:'space',slot:1,ui:'en'});
 await act('tile.tap',{slot:1});
 const v=h.gw.actions.voice;
 console.log(v.dev,execFileSync('fuser',[v.dev],{encoding:'utf8'}));
 beat=setInterval(()=>p.send({type:'ping',t:Date.now()}),400);
 for(let n=0;n<1;n++){
 await act('dictate',{phase:'press'});
 await sleep(1400);
 console.log(execFileSync('pactl',['list','short','source-outputs'],{encoding:'utf8'}));
 await sleep(5100);
 await sleep(600);
 await act('dictate',{phase:'release'});
 await sleep(6500);
 if(fs.readFileSync('editor.log','utf8').toLowerCase().includes('test'))break;
 }
}finally{clearInterval(beat);await h.close()}
