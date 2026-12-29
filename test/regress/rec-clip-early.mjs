// Rec clip pressed right after Song mode goes on while playing: the clip is filed before bar 1 (at < 0), never plays
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
import {setup} from './arranger-lib.mjs';
const r=await rack(NEW);await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureCtx();G.addNode('audio1');G.openMachine('audio1')});await r.up(['audio1']);await sleep(800);
await setup(r,[['A',8,'off']],{clen:1});
const f=r.p.frames().find(f=>f.url().includes('audio.html'));await f.click('#bIn');await sleep(1500);
await r.ev(()=>{const G=RACK_HOST._dbg();G.armToggle(G.D.audio1);G.play()});await sleep(1500);
const got=await r.ev(async()=>{const G=RACK_HOST._dbg(),H=RACK_HOST;
  // press the panel's "Rec clip" when the bar line is 0.45..0.7 s away
  for(;;){const now=H.ctx.currentTime,p=Math.ceil(H.map.posAt(now)/16)*16,d=H.map.timeAt(p)-now;if(d>0.55&&d<0.66)break;await new Promise(r=>setTimeout(r,10))}
  const A=H.audio('audio1');A.songOn();await A.rec();const R=G.CLP.rec;return {recFrom:R&&R.p0,songFrom:G.SONG.p0,at:R&&R.at}});
await sleep(3500);
const c=await r.ev(()=>RACK_HOST._dbg().st.arr.clips.map(c=>({at:c.at,len:c.len})));
console.log(JSON.stringify(got),'clips',JSON.stringify(c),r.errs);ok(got.at>=0,'the recording starts inside the song');await closeAll();
