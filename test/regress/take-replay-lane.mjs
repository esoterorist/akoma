import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
// Stop while recording, Play again before the take's last bar line, move the tempo: the finishing take is re-timed
const r=await rack(NEW);
await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.recButton();G.play()});
await sleep(4500);
const o=await r.ev(async()=>{const G=RACK_HOST._dbg(),R=G.rec;G.stop();const a={state:R.state,endIn:R.endT-RACK_HOST.ctx.currentTime,len:R.endT-R.t0};G.play();await new Promise(r=>setTimeout(r,200));G.setTempo(126);
 return {...a,state2:R.state,len2:R.endT-R.t0,endP:R.endP}});
console.log(o,r.errs);
ok(Math.abs(o.len2-o.len)<0.05,'take length unchanged by the next Play');
await closeAll();
