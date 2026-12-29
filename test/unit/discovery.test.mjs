import test from 'node:test';
import assert from 'node:assert/strict';
import {peer,lanInterface} from '../../server/discovery.mjs';
import {Gateway} from '../../server/gateway.mjs';
const nic={address:'192.168.8.2',netmask:'255.255.255.0'};
const reply={name:'Developer notebook',reply:'token',port:4443};
test('LAN discovery derives the address from the datagram, never a supplied URL',()=>{
 assert.deepEqual(peer({...reply,origin:'https://example.com'},'192.168.8.42',nic,'token'),
 {origin:'https://192.168.8.42:4443',name:reply.name});
 for(const ip of ['192.168.7.42','8.8.8.8','localhost','127.0.0.1'])
  assert.equal(peer(reply,ip,nic,'token'),undefined);
 for(const bad of [{port:0},{port:65536},{port:'443'},{name:'\n'},{reply:'old'}])
  assert.equal(peer({...reply,...bad},'192.168.8.42',nic,'token'),undefined);
 assert.throws(()=>lanInterface('127.0.0.1'));
});
test('only a paired active connection can request a scan and stale results are discarded',async()=>{
 let scans=0,events=[];
 const c={id:'id',device:{},origin:'https://local'};
 const g={active:c,send:(_,m)=>events.push(m),bye:()=>{},directory:{scan:async()=>{scans++;return []}}};
 const run=(client=c,conn='id')=>Gateway.prototype.message.call(g,client,{type:'hosts',conn});
 run({});run({...c});run(c,'stale');assert.equal(scans,0);
 run();run();assert.equal(scans,1);g.active=null;await Promise.resolve();assert.equal(events.length,0);
 g.active=c;run();await Promise.resolve();assert.deepEqual(events,[{type:'hosts',hosts:[]}]);
});
