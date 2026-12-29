// ABU-67: a Scale change while playing stays on the grid; Undo while playing keeps showing the pattern that plays.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
import fs from 'fs';
const src=fs.readFileSync(NEW===8766?'/tmp/base/dev/abusuapa.html':new URL('../../dev/abusuapa.html',import.meta.url),'utf8');
const a=src.indexOf('function ABP_ENGINE(){'),ENG=new Function(src.slice(a,src.indexOf('</script>',a))+';return ABP_ENGINE')()();
for(const rate of [4/3,2/3]){const E=ENG.create(48000);
  const p={len:Array(13).fill(16),rate:1,sh:0,st:Array.from({length:13},()=>Array(32).fill(0)),ac:Array(32).fill(0)};for(let i=0;i<16;i+=4)p.st[0][i]=1;
  const hits=[];E.emit=m=>{if(m.t==='nout'&&m.k==='on')hits.push(m.f)};
  E.msg({t:'nout',on:1});E.msg({t:'sq',Q:{cur:0,pats:[p]}});E.msg({t:'play',p:0,bpm:120,pat:0,at:0});
  const L=new Float32Array(128),R=new Float32Array(128),spf=6000,run=to=>{while(E.frame<to*spf)E.process(L,R,128)};
  run(17);p.rate=rate;E.msg({t:'pat',i:0,p});run(21);p.rate=1;E.msg({t:'pat',i:0,p});run(96);
  const late=hits.filter(f=>f>48*spf).map(f=>+(f/spf%4).toFixed(2));
  ok(late.length&&late.every(x=>Math.min(x,4-x)<.02),'kick back on the beat after rate '+rate.toFixed(2)+' then 1/16: '+late.slice(0,6))}
const r=await rack(NEW);await r.add('abusuapa');const f=r.fr('abusuapa');
await f.evaluate(()=>ensureAudio());
await f.evaluate(()=>{const c=document.querySelector('.sc[data-l="0"][data-i="0"]');c.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup'))});
await f.evaluate(()=>{window.__ep=null;const o=A.node.port.onmessage;A.node.port.onmessage=e=>{if(e.data.t==='sq')window.__ep=e.data.pat;o(e)}});
await r.ev(()=>document.querySelector('#bPlay').click());await sleep(800);
await f.evaluate(()=>document.querySelectorAll('#pats button')[1].click());await sleep(4000);
await f.evaluate(()=>document.querySelector('#bUndo').click());await sleep(800);
const x=await f.evaluate(()=>({shown:S.sq.cur,playing:window.__ep}));
ok(x.shown===x.playing,'after Undo the pattern shown is the one playing: '+JSON.stringify(x));
// Stop before a start that still waits for its bar
{const q=await rack(NEW);await q.add('abusuapa');await q.ev(()=>{RACK_HOST._dbg().D.abusuapa.c.arm=true});const g=q.fr('abusuapa');await g.evaluate(()=>ensureAudio());
await q.p.click('#bPlay');await sleep(1500);await q.p.click('#bStop');await sleep(1500);
await g.evaluate(()=>{window.__pos=0;const o=A.node.port.onmessage;A.node.port.onmessage=e=>{if(e.data&&/^(sq|pos|step)$/.test(e.data.t))window.__pos++;o(e)}});
await q.p.evaluate(async()=>{document.querySelector('#bPlay').click();await new Promise(r=>setTimeout(r,60));document.querySelector('#bStop').click()});
await sleep(1200);const n0=await g.evaluate(()=>window.__pos);await sleep(1500);const n1=await g.evaluate(()=>window.__pos);
ok(n1-n0<3,'Stop right after Play leaves the sequencer stopped ('+(n1-n0)+' steps after it)')}
await closeAll();
