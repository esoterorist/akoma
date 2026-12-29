// a freeze over sections with a tempo lane (different BPM) plays back at the wrong speed, off the grid
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
import {setup} from './arranger-lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(500);
await setup(r,[['A',2,'on'],['B',2,'on']],{lanes:[{k:'tempo'}]});
// tempo lane: A at the low end value, B at a higher one (lane range 40..240)
await r.ev(()=>{const A=RACK_HOST._dbg().st.arr;A.secs[0].au={tempo:[[0,0.4]]};A.secs[1].au={tempo:[[0,0.8]]}});
await r.ev(()=>RACK_HOST._dbg().freeze(['dwennimmen']));
for(let i=0;i<100;i++){await sleep(200);if(await r.ev(()=>!RACK_HOST._dbg().FZ.run&&!RACK_HOST.playing))break}
const z=await r.ev(()=>{const G=RACK_HOST._dbg(),c=G.st.fz.dwennimmen.clips[0],au=G.CLP.A.get(c.a);return {bars:c.len/16,sec:au.n/au.sr,bpm:au.bpm}});
await r.ev(()=>RACK_HOST._dbg().play());
const seen=[];for(let i=0;i<14;i++){await sleep(350);seen.push(await r.ev(()=>{const G=RACK_HOST._dbg();const e=[...G.CLP.on.values()][0];return e&&[+RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime).toFixed(0),RACK_HOST.bpm,+e.srcs[0].src.playbackRate.value.toFixed(3)]}))}
console.log(JSON.stringify(z),'[pos16, bpm, rate]',JSON.stringify(seen),r.errs);
ok(seen.filter(Boolean).every(x=>Math.abs(x[2]-1)<0.01),'audio recorded under the lane plays back at rate 1 under the same lane');await closeAll();
