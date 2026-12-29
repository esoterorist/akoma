import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
// Stop while recording a song with a Tempo lane: the take's end is re-timed to the knob tempo
const r=await rack(NEW);
await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureArr();const a=G.st.arr;a.lanes=[{k:'tempo'}];for(const s of a.secs)s.au={tempo:[[0,(80-40)/200]]};G.setSong(true);G.recButton();G.play()});
await sleep(5000);
const o=await r.ev(()=>{const G=RACK_HOST._dbg(),R=G.rec,H=RACK_HOST;const b={state:R.state,bpm:H.bpm,knob:G.st.bpm};G.stop();
  return Object.assign(b,{after:R.state,bpmLabel:R.meta&&R.meta.bpm,bars:R.meta&&R.meta.bars,seconds:R.endT-R.t0,expected:R.meta&&R.meta.bars*240/R.meta.bpm})});
console.log(o,r.errs);
ok(Math.abs(o.seconds-o.expected)<0.01,'take is a whole number of bars at its own tempo');
await closeAll();
