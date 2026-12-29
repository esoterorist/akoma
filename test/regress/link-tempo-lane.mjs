// Linked: the Tempo lane's tempo on bar 1 is applied here but never sent to the other rack
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
import {pair} from './link-lib.mjs';
import {setup} from './arranger-lib.mjs';
const a=await rack(NEW),b=await rack(NEW);
for(const r of [a,b])await r.ev(()=>RACK_HOST._dbg().ensureCtx());
await setup(a,[['A',8,'on']],{lanes:[{k:'tempo'}],on:true});
await a.ev(()=>{RACK_HOST._dbg().st.arr.secs[0].au={tempo:[[0,0.8]]}});   // a flat 200 BPM
ok(await pair(a,b),'paired');
await a.ev(()=>{RACK_HOST._dbg().play()});await sleep(5000);
const get=r=>r.ev(()=>({playing:RACK_HOST.playing,bpm:RACK_HOST.bpm,pos:+RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime).toFixed(1)}));
const [x,y]=await Promise.all([get(a),get(b)]);
ok(x.playing&&y.playing&&Math.abs(x.bpm-y.bpm)<0.1&&Math.abs(x.pos-y.pos)<2,'both racks run at the lane tempo '+JSON.stringify({host:x,other:y}));
await closeAll();
