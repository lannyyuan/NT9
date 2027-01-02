// The action whitelist and its host-side state. Nothing here accepts text or paths from the phone.
import {shortcuts,launches,Preferences,prefActions,validPref} from './preferences.mjs';
import {PHRASE_SLOTS,locale,phraseText} from './locales.mjs';
import * as tm from './tmux.mjs';
import { Cli, expand } from './cli.mjs';
import { CLI_NAMES, PLACE_ID, Recall } from './recall.mjs';
import { MacPlaces } from './places.mjs';
import path from 'node:path';

const DESKTOP = new Map([['claude', 'com.anthropic.claudefordesktop'], ['codex', 'com.openai.codex'], ['dsh-tui','com.deepseek.dsh'], ['pi',null]]);
// Keep stable wire IDs so old phones cannot confuse an app, a phrase and lock.
const morePhrases = [
  {slot:10,label:{zh:'收到',en:'ACK'},text:'收到'},
  {slot:11,label:{zh:'修测',en:'Fix & test'},text:'修复并跑测试，报告结果。'}
];
const magicPhrases = c => [...c.phrases,...morePhrases];
// The built-in wording: simplified Chinese follows the host config, everything else the fixed table.
const literal=(p,lang)=>p&&(locale(lang)==='zh-CN'?p.label.zh:phraseText(lang,p.slot));
const DEL = ['char', 'word', 'sentence', 'line', 'all'];
const deckSlots = new Map([
  ...['back','forward','reload','address','newTab','closeTab','prevTab','nextTab','hardReload','copyURL','newWindow','restoreTab'].map(op=>['browser.'+op,1]),
  ...['undo','selectAll','copy','paste','newline','save'].map(op=>['editor.'+op,4])
]);
export const ACTIONS = new Set(['input.key','pad.middle','tile.tap','tile.submit',...prefActions,...deckSlots.keys(),'desktop.open', 'agent.select', 'recall.next', 'recall.go', 'recall.resume', 'recall.new', 'magic.trigger', 'magic.submit', 'lock', 'ws.goto', 'ws.back', 'ws.left', 'ws.right', ...DEL.map(u => `del.${u}`), 'pad.cursorHide', 'pad.move', 'pad.dragStart', 'pad.dragEnd', 'pad.tap', 'pad.rightClick', 'pad.goBack', 'pad.enter', 'pad.tidy', 'pad.lineBreak', 'pad.undo', 'pad.scroll', 'pad.nav', 'pad.copy', 'pad.paste', 'dictate']);
const PHASES = ['toggle', 'press', 'release', 'release_held', 'cancel'];
const isSlot = n => Number.isInteger(n) && n >= 1 && n <= 9;
const isDelta = n => Number.isInteger(n) && Math.abs(n) <= 2000;

/** Exact shape check for one request. */
export function wellFormed(m) {
  if (!ACTIONS.has(m.action)) return false;
  const extra = Object.keys(m).filter(k => !['v', 'type', 'id', 'action', 't'].includes(k)).sort().join();
  if(m.action==='input.key')return extra==='code,mods'&&Number.isInteger(m.code)&&
    ((m.code>=0&&m.code<=51&&m.code!==10)||[53,123,124,125,126].includes(m.code))&&Number.isInteger(m.mods)&&m.mods>=0&&m.mods<16;
  if(m.action==='tile.tap'||m.action==='tile.submit')return extra==='slot'&&isSlot(m.slot);
  if(prefActions.includes(m.action))return validPref(m,extra);
  if (m.action === 'magic.submit') return extra==='lang,slot' && PHRASE_SLOTS.includes(m.slot) && !!locale(m.lang);
  if (m.action === 'magic.trigger') return (extra==='slot' || (extra==='lang,slot' && PHRASE_SLOTS.includes(m.slot) && !!locale(m.lang))) && [1,4,5,6,7,8,10,11].includes(m.slot);
  if (['agent.select', 'ws.goto'].includes(m.action)) return extra === 'slot' && isSlot(m.slot);
  if (m.action === 'desktop.open') return DESKTOP.has(m.cli) && (extra === 'cli'||(extra==='cli,window'&&Number.isSafeInteger(m.window)&&m.window>0));
  if (m.action === 'recall.next' || m.action === 'recall.new') return extra === 'cli' && CLI_NAMES.includes(m.cli);
  if (m.action === 'recall.go' || m.action === 'recall.resume') return extra === 'place' && typeof m.place === 'string' && PLACE_ID.test(m.place);
  if (m.action === 'pad.scroll') return extra === 'dy' && isDelta(m.dy) && Math.abs(m.dy)<=300;
  if (m.action === 'pad.nav') return extra === 'count,dir' && ['left','right','up','down','prevWord','nextWord'].includes(m.dir) && Number.isInteger(m.count) && m.count>=1 && m.count<=6;
  const styled = ['arrow','ring','off'].includes(m.cursor);
  if (m.action === 'pad.move') return (extra === 'dx,dy' || (extra==='cursor,dx,dy' && styled)) && isDelta(m.dx) && isDelta(m.dy);
  if (['pad.dragStart','pad.tap','pad.rightClick'].includes(m.action)) return !extra || (extra==='cursor' && styled);
  if (m.action === 'dictate') return extra === 'phase' && PHASES.includes(m.phase);
  return extra === '';
}
const no = (reason, detail) => ({ status: 'rejected', reason, detail });
const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Actions {
  constructor(config, helper, tmuxApi = tm, cli = {}, recall = {}) {
    this.prefs=new Preferences(cli.dir);
    this.config = config; this.helper = helper; this.tmux = tmuxApi; this.cli = new Cli({ helper, ...cli });
    this.recall = new Recall({ mac: new MacPlaces({ helper, cli: this.cli, config: () => this.config }), disabled: () => this.config.agentView === 'slots', ...recall });
    this.desktopApps = new Map(DESKTOP);
    if (config.piDesktopBundleId) this.desktopApps.set("pi", config.piDesktopBundleId);
    this.talk = { on: false, momentary: false };
  }

  async inventory() {
    const bundles = [...this.desktopApps.values()].filter(Boolean);
    const result = await this.helper.call('desktopInventory', { bundles });
    return result.detail?.apps;
  }

  async desktopStatus() {
    const apps = await this.inventory();
    return Object.fromEntries([...this.desktopApps].map(([cli, id]) => {
      const app = apps?.[id], wins = app?.windows ?? [];
      const first = wins.find(w => w.active) ?? wins[0];
      return [cli, { count:wins.length, windows:wins.map(({id,desktop,active})=>({id,desktop,active})).sort((a,b)=>a.id-b.id), active:!!first?.active, desktop:first?.desktop ?? null,
        running:!!app?.running, reason:!id ? 'desktop_unset' : !apps ? 'helper_down' : !app ? 'not_installed' : null }];
    }));
  }

  async desktopOpen(cli, stage, id) {
    const bundleId = this.desktopApps.get(cli);
    if (!bundleId) return no('desktop_unset');
    const apps = await this.inventory();
    if (!apps) return no('helper_down');
    const app = apps[bundleId];
    if (!app) return no('not_installed');
    const wins = app.windows, at = wins.findIndex(w => w.active);
    // Walk a stable sequence even though macOS reorders windows on activation.
    const ordered = [...wins].sort((a,b) => a.id-b.id);
    const target = id!=null ? wins.find(w=>w.id===id) : at < 0 ? wins[0] : ordered[(ordered.findIndex(w=>w.active)+1)%ordered.length];
    if(id!=null&&!target)return no('window_missing');
    const raise = () => this.helper.call('raise', {bundleId,window:target.id}, stage);
    const activate = () => this.helper.call('app',{bundleIds:[bundleId],launch:true},stage);
    let result = target ? await raise() : await activate();
    if (id==null && target && ['window_hidden','no_hotkey','window_missing'].includes(result.reason)) result = await activate();
    if (result.status === 'rejected') return result;
    let last;
    for (let i=0;i<16;i++) {
      const now = (await this.inventory())?.[bundleId]?.windows ?? [];
      const front = now.find(w=>w.active);
      if (front && (!target || front.id===target.id || (id==null && !now.some(w=>w.id===target.id)))) {
        if (last===front.id) return {status:'confirmed',detail:{did:'activated',desktop:front.desktop,gui:cli}};
        last=front.id;
      } else last=null;
      await sleep(85);
    }
    return {status:'timeout',reason:'window_unverified'};
  }

  /** What the phone may show as available right now. Contains names from the host config only. */
  async state() {
    const c = this.config, h = this.helper;
    const caps = (await h.call('caps')).detail;
    const apps = c.agents.filter(a => a.kind === 'app' || a.kind === 'window'), clis = c.agents.filter(a => a.kind === 'cli');
    const cliState = c.agentView === 'slots' && clis.length ? await this.cli.state(clis) : [];
    const items = (await h.call('resolve', { items: [...apps.map(a => [a.bundleId]), ...c.apps.map(a => this.prefs.app(a).bundleIds)] })).detail?.items ?? [];
    const down = !caps, agents = [], slots = c.agentView === 'slots';
    for (const a of slots ? c.agents : []) {
      let target = '', reason = down ? 'helper_down' : null;
      if (a.kind === 'cli') { const x = cliState[clis.indexOf(a)]; agents.push({ slot: a.slot, name: a.name, icon: a.icon ?? 'agent', kind: 'cli', ...x, target: x.folder, enabled: !(reason ??= x.reason), reason }); continue; }
      if (a.kind === 'tmux') { const r = await this.tmux.checkPane(a); target = r.pane?.name ?? a.target; reason ??= r.reason ?? null; }
      else {
        const app = items[apps.indexOf(a)];
        target = a.kind === 'window' ? a.window : app?.name ?? '';
        if (!down) reason = !app ? 'not_installed' : !app.running && !a.launch ? 'not_running' : null;
      }
      agents.push({ slot: a.slot, name: a.name, icon: a.icon ?? 'agent', kind: a.kind, target, enabled: !reason, reason });
    }
    const magic = [
      ...c.apps.map((a, i) => { const r = down ? 'helper_down' : items[apps.length + i] ? null : 'not_installed'; return { slot: a.slot, kind: 'app', label: a.label, icon: a.icon, enabled: !r, reason: r }; }).filter(a=>[1,4].includes(a.slot)),
      ...magicPhrases(c).map(p => ({ slot: p.slot, kind: 'phrase', label: {...p.label, en: ({6:'CONT',7:'Review'})[p.slot] || p.label.en}, icon: p.icon, enabled: !down, reason: down ? 'helper_down' : null })),
    ];
    const w = caps?.workspace;
    return {
      ...(slots ? {} : { recall: this.recall.view(), desktops: await this.desktopStatus(), fresh: CLI_NAMES.map(cli => this.fresh(cli)) }),
      agents, magic, magicSubmit:true, voicePad:true, inputV1:true, prefs:this.prefs.info(), workspace: w ? { count: w.count || null, current: w.current, direct: w.direct, step: w.step } : null,
      dictate: { mode: c.dictate.mode, on: c.dictate.mode === 'startstop' ? this.talk.on : null, reason: c.dictate.mode ? null : 'dictate_unset' },
      autoSubmit: false, locked: caps?.locked ?? false,
    };
  }

  /** Where a new session of this assistant would start. */
  fresh(cli) {
    const cwd = expand(this.config.agents.find(a => a.kind === 'cli' && a.cli === cli && a.do === 'launch')?.cwd ?? '~/work');
    return { cli, folder: path.basename(cwd), reason: !this.cli.which(cli) ? 'cli_missing' : !this.cli.which('tmux') ? 'no_tmux' : null };
  }

  /** Notices desktops and assistants that changed without any event. Returns true when the phone should be told. */
  async recheck() {
    this.helper.call('recheck');
    if (this.config.agentView !== 'slots') { this.recall.poke(true);
      const key = JSON.stringify(await this.desktopStatus());
      const changed = this.lastDesktop !== key; this.lastDesktop = key; return changed; }
    if (!this.config.agents.some(a => a.kind === 'cli') || this.now() - (this.checked ?? 0) < 4000) return false;
    this.checked = this.now();
    const s = await this.cli.signature(), changed = this.panes !== undefined && s !== this.panes; this.panes = s; return changed;
  }
  now() { return Date.now(); }

  run(m, stage, alive=()=>true) {
    const h = this.helper, c = this.config, [group, verb] = m.action.split('.');
    if(m.action==='input.key'){
      if(this.dragging||this.talk.momentary)return no('busy');
      return h.call('inputKey',{code:m.code,mods:m.mods},stage);
    }
    if(m.action==='tile.tap'||m.action==='tile.submit'){
      const tile=this.prefs.tile(m.slot);
      if(!tile||this.dragging)return no('unbound');
      const submit=m.action==='tile.submit';
      if(tile.choice==='phrase')return this.insertPhrase(tile.text,'#'+m.slot,submit,stage,alive);
      if(submit)return no('unbound');
      if(launches.has(tile.choice))return h.call('app',{bundleIds:[launches.get(tile.choice)],launch:true},stage);
      return h.call('tileKey',{key:shortcuts.get(tile.choice)},stage);
    }
    if(prefActions.includes(m.action)){
      const base=literal(magicPhrases(c).find(p=>p.slot===m.slot),m.lang);
      return this.prefs.run(m,h,base,alive);
    }
    if (deckSlots.has(m.action)) {
      const app=c.apps.find(x=>x.slot===deckSlots.get(m.action));
      if(!app || this.dragging)return no('target_changed');
      return h.call('deck',{op:verb,bundleIds:this.prefs.app(app).bundleIds},stage);
    }
    if (m.action === 'desktop.open') return this.desktopOpen(m.cli, stage, m.window);
    if (group === 'recall') return verb === 'next' ? this.recall.next(m.cli, stage) : verb === 'new' ? this.recall.launch(m.cli, stage) : verb === 'go' ? this.recall.go(m.place, stage) : this.recall.resume(m.place, stage);
    if (m.action === 'agent.select') return this.agent(c.agents.find(a => a.slot === m.slot), stage);
    if (m.action === 'magic.submit') return this.magic(m.slot, stage, m.lang, true, alive);
    if (m.action === 'magic.trigger') return this.magic(m.slot, stage, m.lang);
    if (m.action === 'lock') return no('unbound'); // Retired clients cannot lock the Mac.
    if (m.action === 'dictate') return this.dictate(m.phase, stage);
    if (group === 'ws') return verb === 'goto' ? h.call('goto', { n: m.slot }, stage) : verb === 'back' ? h.call('back', {}, stage) : h.call('step', { dir: verb === 'left' ? -1 : 1 }, stage);
    if (group === 'del') return h.call('del', { unit: verb, terminals: c.terminals }, stage);
    if (m.action==='pad.tidy'||m.action==='pad.lineBreak'){
      if(this.dragging||this.talk.momentary)return no('busy');
      return h.call(verb,{},stage);
    }
    if (group==='pad'&&verb==='dragStart') this.dragging=true;
    if (group==='pad'&&verb==='dragEnd') this.dragging=false;
    if (m.action === 'pad.nav') return h.call('nav', {dir:m.dir,count:m.count}, stage);
    if (m.action === 'pad.scroll') return h.call('scroll', {dy:m.dy}, stage);
    if (m.action==='pad.cursorHide') {this.cursorActive=false;return h.call('cursorHide',{},stage)}
    if (group==='pad' && ['move','tap','rightClick','dragStart'].includes(verb)) {
      const args=verb==='move'?{dx:m.dx,dy:m.dy}:{};
      if(m.cursor){args.cursor=m.cursor;this.cursorActive=m.cursor!=='off'}
      return h.call(verb,args,stage);
    }
    return h.call(verb, {}, stage);
  }

  async agent(a, stage) {
    if (!a) return no('unbound');
    if (a.kind === 'cli') return this.cli.run(a, this.config.cliTerminal, stage);
    if (a.kind !== 'tmux') return this.helper.call('app', { bundleIds: [a.bundleId], launch: a.launch === true, ...(a.kind === 'window' ? { window: a.window } : {}) }, stage);
    const r = await this.tmux.checkPane(a);
    if (r.reason) return no(r.reason);
    // The terminal must already be open, and its check runs before any pane is switched.
    const front = await this.helper.call('app', { bundleIds: [a.terminal], launch: false }, stage);
    if (front.status !== 'confirmed') return front;
    await this.tmux.tmux(['select-window', '-t', r.pane.id], a.socket);
    await this.tmux.tmux(['select-pane', '-t', r.pane.id], a.socket);
    const now = await this.tmux.checkPane(a);
    return now.pane?.active ? { status: 'confirmed' } : { status: 'timeout', reason: now.reason ?? 'no_confirm' };
  }

  // Read only the live prompt row of an unambiguous foreground tmux pane.
  async promptProof(text) {
    const mac=this.recall.mac;
    if(!mac.tm || !this.recall.places.some(p=>p.live&&p.pane))return null;
    const list=await mac.scan(), f=list&&await mac.locate(list), tmux=f?.inst?.tmux;
    if(!tmux?.visible||!f.window||!f.pid)return null;
    const {socket,pane}=tmux;
    const cursor=async()=> (await mac.tm(socket,'display-message','-p','-t',pane,
      '#{pane_active}#{window_active}#{pane_in_mode}:#{cursor_y}:#{cursor_x}'))?.trim();
    const state=await cursor(),match=/^110:(\d+):(\d+)$/.exec(state||'');
    if(!match)return null;
    const row=await mac.tm(socket,'capture-pane','-p','-t',pane,'-S',match[1],'-E',match[1]);
    if(!row||!['❯','›','>','❱'].some(mark=>row.trim()===mark+' '+text)||await cursor()!==state)return null;
    return {proofPid:f.pid,proofWindow:f.window};
  }

  async magic(slot, stage, lang='zh', submit=false, alive=()=>true) {
    if(submit && !PHRASE_SLOTS.includes(slot)) return no('unbound');
    const c = this.config;
    if (![1,4,5,6,7,8,10,11].includes(slot)) return no('unbound');
    const app = c.apps.find(a => a.slot === slot);
    if (app) return this.helper.call('app', { bundleIds: this.prefs.app(app).bundleIds, launch: true }, stage);
    const p = magicPhrases(c).find(x => x.slot === slot);
    if (!p) return no('unbound');
    const base=literal(p,lang), text=this.prefs.text(slot,lang,base);
    return this.insertPhrase(text,base,submit,stage,alive);
  }
  async insertPhrase(text,base,submit,stage,alive){
    let proof=null;
    if(submit && this.pendingPhrase===text){
      const started=Date.now();
      try{proof=await this.promptProof(text)}catch{} // unavailable evidence means insert + Return
      if(!alive()||Date.now()-started>1500)return no('expired');
    }
    this.pendingPhrase=null;
    const r=await this.helper.call('phrase',submit?{text,submit:true,...proof}:{text},stage);
    if(!submit && ['dispatched','confirmed'].includes(r.status))this.pendingPhrase=text;
    return r.status==='rejected' ? {...r,detail:{preview:base}} : r;
  }

  /**
   * Dictation follows the host's record of what was sent.
   * toggle: one shortcut flips an unknown state, so one press sends it once and a hold cannot be honoured.
   * startstop: separate shortcuts. hold: the shortcut is held only while the key is down.
   */
  async dictate(phase, stage) {
    const h = this.helper, k = this.talk;
    const d = (k.on && k.bound) || this.dictationKeys?.() || this.config.dictate;
    const dual = d.mode === 'dual', mode = dual ? 'hold' : d.mode;
    const hotkey = dual ? d.holdHotkey : d.hotkey, stopHotkey = d.stopHotkey;
    if (!mode) return no('dictate_unset', { phase });
    const out = (r, sent, note) => ({ ...r, detail: { phase, ...(r.status === 'dispatched' || r.status === 'confirmed' ? { sent, note } : {}) } });
    if (phase === 'toggle') {
      if (!dual || k.on) return no('unavailable', { phase });
      const result=out(await h.call('hotkey', {key:d.hotkey}, stage), 'toggle');
      // This only records a possible NT9 latch. CoreAudio must confirm it.
      if(this.dictationKeys && result.detail.sent)this.macToggleAt=Date.now();
      return result;
    }
    const idle = { status: 'dispatched', detail: { phase } };
    const stop = async note => { k.on = k.momentary = false; delete k.bound; return out(await h.call('hotkey', mode === 'hold' ? { key: hotkey, phase: 'up' } : { key: stopHotkey }, stage), 'stop', note); };
    if (phase === 'press') {
      if (mode === 'toggle') return out(await h.call('hotkey', { key: hotkey }, stage), 'toggle');
      if (k.on) return stop();
      const r = await h.call('hotkey', { key: hotkey, ...(mode === 'hold' ? { phase: 'down' } : {}) }, stage);
      if (r.status === 'dispatched') { k.on = k.momentary = true; k.bound = d; }
      return out(r, 'start');
    }
    if (mode === 'toggle') return phase === 'release_held' ? { ...idle, detail: { phase, note: 'hold_unavailable' } } : idle;
    if (!k.momentary) return idle;
    if (mode === 'hold') return stop(phase === 'release' ? 'latch_unavailable' : undefined);
    if (phase === 'release') { k.momentary = false; return idle; }
    return stop();
  }
  /** Link lost, device revoked or service stopping: end a talk that depends on a finger being down. */
  async linkLost() {
    if(this.cursorActive){this.cursorActive=false;await this.helper.call('cursorHide',{}).catch(()=>{})}
    if(this.dragging){this.dragging=false;await this.helper.call('dragEnd',{}).catch(()=>{});}
    if(this.talk.momentary)return this.dictate('cancel');
  }
}
