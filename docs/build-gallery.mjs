import fs from 'node:fs';
const here = new URL('./',import.meta.url);
const images=fs.readdirSync(new URL('screenshots/',here)).filter(x=>x.endsWith('.png')).sort();
const labels=['Agent','Workspace','Magic Key','Backspace','Dictate','Settings'];
if(images.length!==labels.length)throw Error('Expected six screenshots');
const data=images.map(x=>fs.readFileSync(new URL('screenshots/'+x,here)).toString('base64'));
fs.writeFileSync(new URL('NT9-Gallery.html',here),`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Virtual NT9 · R4</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b1116;color:#ecf6f5;font:15px system-ui;min-height:100svh;display:grid;place-items:center}
main{width:min(96vw,1420px,calc((100svh - 132px)*2.16));min-width:min(94vw,440px)}
header,footer,nav{display:flex;align-items:center;justify-content:space-between;gap:6px}
header{padding:10px 0}b{font-size:19px}small{color:#9aaeb5}output{font:14px monospace;color:#96e9cb}
section{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:14px;outline-offset:3px}
section::-webkit-scrollbar{display:none}img{display:block;width:100%;flex:none;scroll-snap-align:start;scroll-snap-stop:always}
button{background:#1b2933;color:#e7f3f2;border:0;border-radius:9px;font:inherit;min-height:40px;cursor:pointer;flex:1}
button[aria-current=true]{color:#0a2320;background:#99e4cb;font-weight:600}
footer{padding-top:10px}footer button{max-width:52px;font-size:21px}nav{margin-top:10px}
@media(max-width:580px){nav{display:grid;grid-template-columns:repeat(3,1fr)}button{font-size:13px}}
@media(max-height:470px){header{display:none}main{width:min(98vw,calc((100svh - 94px)*2.16))}footer,nav{margin-top:3px;padding:0}button{min-height:35px}}
</style>
<main><header><div><b>Virtual NT9</b>　<small>R4 · Mac + Phone</small></div><small>English UI · Simulated Mac</small></header>
<section tabindex="0" aria-label="NT9 screens">${data.map((d,i)=>'<img draggable="false" alt="'+labels[i]+'" src="data:image/png;base64,'+d+'">').join('')}</section>
<nav>${labels.map(x=>'<button>'+x+'</button>').join('')}</nav>
<footer><button aria-label="Previous">←</button><output></output><button aria-label="Next">→</button></footer></main>
<script>
const track=document.querySelector('section'),tabs=[...document.querySelectorAll('nav button')],arrows=document.querySelectorAll('footer button');
let index=0;
function mark(n){index=Math.max(0,Math.min(5,n));tabs.forEach((b,i)=>b.setAttribute('aria-current',i===index));document.querySelector('output').textContent='0'+(index+1)+' / 06  ·  '+tabs[index].textContent}
function go(i){mark((i+6)%6);track.scrollTo({left:index*track.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
tabs.forEach((b,i)=>b.onclick=()=>go(i));arrows.forEach((b,i)=>b.onclick=()=>go(index+(i?1:-1)));
track.onscroll=()=>mark(Math.round(track.scrollLeft/track.clientWidth));
document.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();go(index+(e.key==='ArrowRight'?1:-1))}};
window.onresize=()=>track.scrollLeft=index*track.clientWidth;mark(0)
</script></html>`);
