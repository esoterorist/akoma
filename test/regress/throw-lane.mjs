import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
// Mixer Throw held while a Dly send lane plays: the lane's ramps override it
const r=await rack(NEW);
await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.addNode('dub');G.ensureArr();const a=G.st.arr;a.lanes=[{k:'m:akoben:dl'}];for(const s of a.secs)s.au={'m:akoben:dl':[[0,0.2]]};G.setSong(true);G.play()});
await sleep(2000);
const before=await r.ev(()=>RACK_HOST._dbg().D.akoben.ch.sDl.gain.value);
await r.ev(()=>{const G=RACK_HOST._dbg();G.D.akoben.thr=true;G.applyMix()}); // what throwBtn's go(true) does
await sleep(1500);
const held=await r.ev(()=>RACK_HOST._dbg().D.akoben.ch.sDl.gain.value);
console.log({before,held,want:1},r.errs);
ok(held>0.9,'Throw opens the send while a Dly lane plays');
await closeAll();
