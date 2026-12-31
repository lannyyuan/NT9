import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = file=>readFileSync(new URL(file,import.meta.url),'utf8');
const html=read('../../build/ios/assets/2.html');
const mic=html.slice(html.indexOf('let mic=null;'),html.indexOf('function prefsReply('));
for(const medium of ['ble','wifi'])test(medium+' opt-in, ready, Opus packet pair and stop',async()=>{
  const sent=[],probes=[];
  let capture=0, stopped=0, encoder, config, sink, output;
  const track={stop(){stopped++}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const ctx={
    medium,document:{getElementById:()=>null,querySelector:()=>({classList:{add(){},remove(){}}})},
    sheet:{},sheetWelcome(){},MutationObserver:class{observe(){}},
    live:true,ws:{depth:0},conn:'session',send0:m=>sent.push(m),
    $:()=>null,toast(){},t:x=>x,voiceState(){},mediumLabel:()=>medium,
    b64:data=>Buffer.from(data).toString('base64'),store:{get:()=>null},S:{},
    navigator:{mediaDevices:{getUserMedia:async opts=>{
      assert.equal(opts.video,false);capture++;return stream;
    }}},
    AudioData:class{}, AudioContext:class{
      resume(){return Promise.resolve()}
      createMediaStreamSource(){return {connect(){}}}
      createGain(){return sink={gain:{value:1},connect(){}}}
      createScriptProcessor(){return {connect(x){output=x},disconnect(){}}}
      close(){return Promise.resolve()}
    },
    AudioEncoder:class{
      static async isConfigSupported(c){probes.push(c);return {supported:true}}
      constructor(opts){encoder=opts}
      configure(c){config=c}
      close(){}
    },
    clearTimeout,setTimeout
  };
  ctx.window=ctx;
  runInNewContext(mic+'\n'+read('../../shared/PhoneAudio.js'),ctx);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(capture,0);
  await ctx.micStart(true);
  assert.equal(capture,1);assert.equal(output,sink);assert.equal(sink.gain.value,0);
  assert.equal(config.codec,'opus');
  assert.equal(config.sampleRate,48000);
  assert.equal(config.numberOfChannels,1);
  assert.equal(config.opus.frameDuration,medium==='ble'?60000:20000);
  assert.deepEqual(probes.find(c=>c.bitrate===config.bitrate),config);
  const chunk={byteLength:3,copyTo:b=>b.set([1,2,3])};
  encoder.output(chunk);
  ctx.micReply({event:'ready'});
  encoder.output(chunk);
  assert.equal(sent.length,1);
  encoder.output(chunk);
  ctx.micStop();
  encoder.output(chunk);
  assert.equal(stopped,1);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)),[
    {type:'mic',op:'start',conn:'session',test:true},
    {type:'mic',op:'data',conn:'session',i:1,a:['AQID','AQID']},
    {type:'mic',op:'stop',conn:'session'}
  ]);
});
