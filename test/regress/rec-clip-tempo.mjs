// A clip take (Rec clip armed, then Play) holds the Tempo lane still for the whole first bar: clipResync sends the next
// bar line to the machines, and the tempo may only move from the furthest line sent.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const run=async rec=>{const r=await rack(NEW);await r.add('dwennimmen');
  await r.ev(async rec=>{const G=RACK_HOST._dbg();G.ensureCtx();const A=G.ensureArr();G.setTempo(120);
    A.scenes=[{id:'on',name:'on',col:0,pat:{dwennimmen:-2}}];A.secs=[{id:'A',name:'A',bars:4,sc:'on',fo:null,key:null,au:{tempo:[[0,0.4],[32,0.8]]}}];   // 120 -> 200 over 2 bars
    A.lanes=[{k:'tempo'}];A.clips=[];A.sel=0;A.loop='off';A.on=true;if(rec){G.armToggle(G.D.dwennimmen);await G.clipRecButton()}await G.play()},rec);
  const seen=[];for(let i=0;i<9;i++){await sleep(200);seen.push(await r.ev(()=>[+RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime).toFixed(1),+RACK_HOST.bpm.toFixed(0),+(15/RACK_HOST.segs(RACK_HOST.ctx.currentTime)[0].spp).toFixed(0)]))}
  await r.ev(()=>RACK_HOST._dbg().stop());await r.close();return seen};
const plain=await run(false),rec=await run(true);
console.log('[16th, knob bpm, tempo the song really runs at] plain Play     ',JSON.stringify(plain));console.log('same, with Rec clip armed ',JSON.stringify(rec));
const at=(s,p)=>s.filter(x=>x[0]<p).pop()[2];
ok(Math.abs(at(plain,13)-at(rec,13))<8,'in bar 1 the Tempo lane runs the same while a clip is recorded');
await closeAll();
