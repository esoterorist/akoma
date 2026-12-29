// AKB-03 / ANA-12 export at a rack tempo of 127.3 is rendered at 127.5
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('akoben','ananse');
await r.ev(()=>RACK_HOST._dbg().setTempo(127.3));await sleep(800);
for(const id of ['akoben','ananse']){const o=await r.fr(id).evaluate(async()=>{await (window.ensureAudio||(()=>0))();const got={};const R=window.renderJob;window.renderJob=async(J,p)=>{got.bpm=J.bpm;got.bars=J.frames/(J.sr*240/127.3);got.steps=J.frames/(J.sr*15/J.bpm);return R(J,p)};
  A.dl={save:async f=>{got.file=f.filename}};await exportPattern();got.own=S.bpm;return got});
  console.log(id,o);ok(Math.abs(o.own-127.3)<.01,id+': export '+o.file+' renders '+o.steps+' steps at '+o.own+' BPM, the rack plays 127.3')}
await closeAll();
