import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {hostKeys,parseKeys} from '../../server/host-keys.mjs';
import {Actions} from '../../server/actions.mjs';
test('Mac dual reads YAML between gestures, never changes a held key',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nt9-keys-')),file=path.join(dir,'host.yaml');
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const changes=[],keys=hostKeys('mac',file,()=>{});
 const base={mode:'dual',hotkey:'rightalt+space',holdHotkey:'rightcmd'};
 const a={talk:{},dictationKeys:()=>keys(base),helper:{call:async(_,m)=>{changes.push([m.key,m.phase]);return {status:'dispatched'}}},dictate:Actions.prototype.dictate};
 assert.equal(a.dictationKeys().holdHotkey,'rightcmd');
 const set=k=>fs.writeFileSync(file,'dictate:\n  hotkey: rightalt+space\n  holdHotkey: '+k+' # long press\n');
 set('RightAlt');await a.dictate('toggle');await a.dictate('press');set('rightcmd');await a.dictate('release_held');await a.dictate('press');await a.dictate('cancel');
 assert.deepEqual(changes,[['rightalt+space',undefined],['rightalt','down'],['rightalt','up'],['rightcmd','down'],['rightcmd','up']]);
 set('bad');assert.equal(a.dictationKeys().holdHotkey,'rightcmd');
});
test('Leo accepts only supported Typeless pulse bindings',()=>{
 assert.equal(parseKeys('dictate:\n  hotkey: "RightAlt"','leo').hotkey,'rightalt');
 assert.equal(parseKeys('dictate:\n  hotkey: rightctrl+space','leo').hotkey,'rightctrl+space');
 for(const k of ['abc','rightalt\n  hotkey: leftalt','rightalt\n  holdHotkey: rightalt'])assert.throws(()=>parseKeys('dictate:\n  hotkey: '+k,'leo'));
});
