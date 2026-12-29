import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { Recall } from '../../server/recall.mjs';
import { activeDsh, archiveFor, sessionFolder } from '../../server/dsh-session.mjs';

test('USB heartbeats leave the pending focus scan intact', t => {
  const r = new Recall({});
  t.after(() => r.stop());
  r.poke();
  const first = r.settling;
  assert.ok(first);
  r.poke(true);
  assert.equal(r.settling, first);
  r.poke();
  assert.notEqual(r.settling, first);
});

test('DSH requires a child lock and a unique matching archive', async t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'nt9-dsh-')));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const id = '11111111-1111-4111-8111-111111111111';
  const dir = path.join(root,'sessions','one',id);
  fs.mkdirSync(dir,{recursive:true});
  const file = path.join(dir,'session.v4.jsonl.zstd');
  fs.writeFileSync(file,'');
  const probe = async (cmd,args) => {
    if (cmd.endsWith('/ps')) return {ok:true,out:'51 1\n52 51\n53 52\n90 1'};
    assert.equal(args[2],'51,52,53');
    return {ok:true,out:'n'+dir+'/session.lock\n'};
  };
  assert.equal(await activeDsh(root,51,probe),id);
  assert.equal(await activeDsh(root,51,async()=>({ok:true,out:''})),null);
  if (zlib.zstdCompressSync) {
    for (const value of [id,'wrong']) {
      fs.writeFileSync(file,zlib.zstdCompressSync(JSON.stringify({id:value,cwd:root})+'\n'));
      assert.equal(await sessionFolder(file,id),value===id?root:null);
    }
  }
  fs.mkdirSync(path.join(root,'sessions','two',id),{recursive:true});
  fs.copyFileSync(file,file.replace('/one/','/two/'));
  assert.equal(archiveFor(root,id),null);
  assert.equal(await activeDsh(root,51,probe),null);
});
