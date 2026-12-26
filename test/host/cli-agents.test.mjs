// Launch, activate and resume rules with stand-in programs in a private tmux server. Opens no window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Cli } from '../../server/cli.mjs';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'nt9c-'))), at = (...p) => path.join(dir, ...p), sleep = ms => new Promise(r => setTimeout(r, ms));
const S = { claude: '11111111-1111-4111-8111-111111111111', codex: '22222222-2222-4222-8222-222222222222', pi: '33333333-3333-4333-8333-333333333333' };
for (const d of ['bin', 'work', 'claude/sessions', 'claude/projects/w', 'codex/sessions/2026/01/01', 'pi/sessions/w']) fs.mkdirSync(at(d), { recursive: true });
const files = { claude: at('claude/projects/w', `${S.claude}.jsonl`), codex: at('codex/sessions/2026/01/01', `rollout-2026-01-01T00-00-00-${S.codex}.jsonl`), pi: at('pi/sessions/w', `t_${S.pi}.jsonl`) };
for (const f of Object.values(files)) fs.writeFileSync(f, JSON.stringify({ cwd: at('work') }) + '\n');
// Records its arguments, registers like Claude Code, keeps the rollout open like Codex (late, like Codex), exits at once when told.
fs.writeFileSync(at('stub.c'), `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
int main(int c,char**v){char p[2048];const char*d=getenv("STUB_DIR");if(!d||access(strcat(strcpy(p,d),"/fail"),F_OK)==0)return 1;
char*id="";for(int i=1;i<c;i++)if(strlen(v[i])==36)id=v[i];
snprintf(p,2048,"%s/args",d);FILE*f=fopen(p,"a");fprintf(f,"%d",getpid());for(int i=0;i<c;i++)fprintf(f," %s",v[i]);fprintf(f,"\\n");fclose(f);
if(strstr(v[0],"claude")){snprintf(p,2048,"%s/claude/sessions/%d.json",d,getpid());f=fopen(p,"w");fprintf(f,"{\\"sessionId\\":\\"%s\\"}",id);fclose(f);}
if(strstr(v[0],"codex")&&*id){if(c>2)sleep(4);snprintf(p,2048,"%s/codex/sessions/2026/01/01/rollout-2026-01-01T00-00-00-%s.jsonl",d,id);fopen(p,"r");}
sleep(60);return 0;}`);
execFileSync('/usr/bin/cc', ['-w', '-o', at('stub'), at('stub.c')]);
for (const c of Object.keys(S)) fs.copyFileSync(at('stub'), at('bin', c));

const env = { ...process.env, PATH: `${at('bin')}:${process.env.PATH}`, STUB_DIR: dir, CLAUDE_CONFIG_DIR: at('claude'), CODEX_HOME: at('codex'), PI_CODING_AGENT_DIR: at('pi') }; delete env.CLAUDECODE;
const helper = { log: [], gate: { status: 'ok' }, async call(cmd, a) { this.log.push([cmd, a?.window ?? a?.bundleId]); return cmd === 'gate' ? this.gate : { status: cmd === 'window' ? 'confirmed' : 'ok' }; } };
const cli = new Cli({ helper, env, dir, socket: `nt9c${process.pid}` });
cli.show = async function (x) { return this.helper.call('window', { window: this.title(x) }); }; // the real window is covered by the live test
const go = (c, d, session = null) => { cli.lastLaunch = {}; return cli.run({ cli: c, do: d, cwd: at('work'), session }, 'com.apple.Terminal'); };
const calls = () => { try { return fs.readFileSync(at('args'), 'utf8').trim().split('\n').map(l => l.replace(/^\d+ \S*\//, '')); } catch { return []; } };
const reset = async () => { await cli.tmux('kill-server'); fs.rmSync(at('args'), { force: true }); await sleep(100); };
test.after(() => cli.tmux('kill-server'));

test('dry run and a locked Mac start nothing', async () => {
  helper.gate = { status: 'rejected', reason: 'dry_run' };
  for (const c of Object.keys(S)) { assert.equal((await go(c, 'launch')).reason, 'dry_run'); assert.equal((await go(c, 'resume', S[c])).reason, 'dry_run'); }
  helper.gate = { status: 'ok' }; assert.deepEqual(calls(), []);
});
test('launch uses the fixed arguments, activate finds the same process, a double tap opens one', async () => {
  for (const c of Object.keys(S)) {
    assert.equal((await go(c, 'activate')).reason, 'cli_none');
    const [r, twice] = await Promise.all([go(c, 'launch'), cli.run({ cli: c, do: 'launch', cwd: at('work') }, 'x')]);
    assert.equal(r.status, 'confirmed'); assert.equal(twice.reason, 'rate_limited');
    const a = await go(c, 'activate'); assert.equal(a.detail.pid, r.detail.pid); assert.equal(a.detail.did, 'activated');
  }
  assert.match(calls().join('\n'), /^claude --session-id [0-9a-f-]{36}\ncodex --no-daemon\npi --session-id [0-9a-f-]{36}$/);
  assert.equal(new Set(helper.log.filter(x => x[0] === 'window').map(x => x[1])).size, 3, 'one window title for each');
});
test('activate prefers the one shown last, and an exact session when the slot names it', async () => {
  await reset();
  const a = await go('claude', 'launch'), b = await go('claude', 'launch');
  assert.equal((await go('claude', 'activate')).detail.pid, b.detail.pid);
  const ida = (await cli.list()).find(x => x.pid === a.detail.pid).session;
  assert.equal((await go('claude', 'activate', ida)).detail.pid, a.detail.pid);
});
test('resume opens that session in its own folder once, then reuses it', async () => {
  await reset();
  for (const c of Object.keys(S)) {
    const first = go(c, 'resume', S[c]), quick = go(c, 'resume', S[c]), r = await first; assert.equal((await quick).detail.pid, r.detail.pid, 'two quick taps');
    assert.deepEqual([c, r.status, r.detail.did, r.detail.session], [c, 'confirmed', 'resumed', S[c].slice(-8)]);
    const again = await go(c, 'resume', S[c]); assert.equal(again.detail.pid, r.detail.pid);
  }
  assert.deepEqual(calls(), [`claude --resume ${S.claude}`, `codex resume --no-daemon ${S.codex}`, `pi --session ${files.pi}`]);
  assert((await cli.list()).every(x => x.cwd === at('work')));
});
test('no second copy of a session open elsewhere; unknown sessions and dead programs are reported', async () => {
  await reset();
  const other = Object.fromEntries(['claude', 'codex', 'pi'].map(c => [c, spawn(at('bin', c), [S[c]], { env, cwd: at('work'), stdio: 'ignore' })])); await sleep(400);
  assert.equal((await go('claude', 'resume', S.claude)).reason, 'session_busy'); assert.equal((await go('codex', 'resume', S.codex)).reason, 'session_busy');
  assert.match((await go('pi', 'resume', S.pi)).reason, /session_(busy|unsure)/);
  for (const p of Object.values(other)) p.kill(); await sleep(200);
  assert.equal((await go('claude', 'resume', S.pi)).reason, 'session_missing'); assert.equal((await go('claude', 'resume')).reason, 'session_unset');
  fs.writeFileSync(at('fail'), ''); assert.equal((await go('codex', 'launch')).reason, 'cli_exited'); fs.rmSync(at('fail'));
  assert.deepEqual(await cli.list(), []);
});
