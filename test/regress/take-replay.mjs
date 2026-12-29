// Stop, Play again before the take's last bar line, then a tempo change: the finished take's end moves to the new map.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const r=await rack(NEW); await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.st.recLen=0;G.connect('out','rec');G.setTempo(120);G.recButton();G.play()});
await sleep(6300);   // about 3 bars
await r.ev(async()=>{const G=RACK_HOST._dbg();G.stop();await G.play();G.setTempo(121)});
await sleep(10000);
const x=await r.ev(()=>{const G=RACK_HOST._dbg(),t=G.rec.takes[0];return {state:G.rec.state,t:t&&{bars:t.bars,dur:t.dur}}});
console.log(JSON.stringify(x)); if(r.errs.length)console.log(r.errs.slice(0,3));
ok(x.t&&Math.abs(x.t.dur-x.t.bars*2)<0.1,'take is as long as the bars it says');
await closeAll();
