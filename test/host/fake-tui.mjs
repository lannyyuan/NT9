// Imitates an assistant's input box for the tmux tests. Never contacts anything.
const mode = process.argv[2], rule = '─'.repeat(40); let text = mode === 'draft' ? 'draft' : '', sent = [];
const draw = () => process.stdout.write('\x1b[2J\x1b[H' + (mode === 'approval' ? `Do you want to proceed?\r\n❯ 1. Yes\r\n  2. No\r\n` : `sent:${sent.join(',')}\r\n${rule}\r\n❯\u00a0${text}\r\n${rule}\r\n  ? for shortcuts\r\n`));
process.stdin.setRawMode(true); process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { for (const c of d) { if (c === '\r') { sent.push(text); text = ''; } else text += c; } draw(); }); draw();
