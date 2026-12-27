// tmux targets. Arguments are always passed as an array, never through a shell.
import { execFile } from 'node:child_process';

export const tmux = (args, socket) => new Promise(ok =>
  execFile('tmux', ['-u', ...(socket ? ['-L', socket] : []), ...args], { timeout: 1500 }, (err, out) => ok(err ? null : out)));

const FMT = '#{pane_id}\t#{session_name}:#{window_index}.#{pane_index}\t#{pane_current_command}\t#{pane_dead}\t#{session_attached}\t#{window_active}#{pane_active}\t#{pane_in_mode}';
export async function findPane(a) {
  const out = await tmux(['list-panes', '-a', '-F', FMT], a.socket);
  for (const line of (out ?? '').split('\n')) {
    const [id, name, command, dead, attached, active, inMode] = line.split('\t');
    if (id && (id === a.target || name === a.target)) return { id, name, command, dead: dead === '1', attached: attached !== '0', active: active === '11', inMode: inMode !== '0' };
  }
  return null;
}
export async function checkPane(a) {
  const p = await findPane(a);
  if (!p || p.dead) return { reason: 'tmux_missing' };
  if (!a.command.includes(p.command)) return { reason: 'tmux_changed' };
  if (!p.attached) return { reason: 'tmux_detached' };
  return { pane: p };
}

/**
 * Text in Claude Code's input box, or null when the screen is not plainly an idle input box.
 * The box is one prompt line between two horizontal rules, with at most a few status lines below.
 */
export function readPrompt(screen) {
  const lines = screen.replace(/\s+$/, '').split('\n').map(l => l.replace(/\u00a0/g, ' ').trimEnd());
  const rule = l => /^\s*─{10,}/.test(l ?? '');
  for (let i = lines.length - 2; i >= Math.max(1, lines.length - 8); i--) {
    const m = /^\s*[❯>](?: (.*))?$/.exec(lines[i]);
    if (m) return rule(lines[i - 1]) && rule(lines[i + 1]) ? (m[1] ?? '').trim() : null;
  }
  return null;
}
export async function screenOf(pane, socket) { return (await tmux(['capture-pane', '-p', '-t', pane], socket)) ?? ''; }
