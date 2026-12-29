// Render with a number-of-bars Length in Song mode, where a section has a Tempo lane slower than the Clock: the render runs out of room.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const r=await rack(NEW); await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureCtx();G.ensureArr();const a=G.st.arr;a.on=true;a.view='sections';a.loop='off';
  for(const s of a.secs){s.au=s.au||{};s.au.tempo=[[0,(60-40)/200]]} a.lanes=[{k:'tempo',h:58}];G.st.recLen=8;G.connect('out','rec');G.renderTake()});
let msg='';for(let i=0;i<90;i++){await sleep(500);const s=await r.ev(()=>({t:document.querySelector('#toast').textContent,n:RACK_HOST._dbg().rec.takes.length,on:!!RACK_HOST._dbg().RND.f}));msg=s.t;if(!s.on)break}
const n=await r.ev(()=>RACK_HOST._dbg().rec.takes.length);
console.log('toast:',msg,'| takes:',n); if(r.errs.length)console.log(r.errs.slice(0,3));
ok(n===1,'8-bar render at a 60 BPM tempo lane gives a take');
await closeAll();
