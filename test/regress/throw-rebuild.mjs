// Held Throw stays on when the phone view (or Mixer) rebuilds under the finger
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);
await r.p.setViewportSize({width:420,height:900});
await r.ev(()=>{const H=RACK_HOST._dbg();if(!H.st.nodes.dub)H.addNode('dub');H.ensureCtx();document.querySelector('#bPhone').click()});
await r.up(['akoben']); await sleep(500);
const box=await r.p.locator('.phv .phm[aria-label="AKB-03"] .throw').boundingBox();
const thr=()=>r.ev(()=>{const d=RACK_HOST._dbg().D.akoben;return {thr:!!d.thr,send:+d.ch.sDl.gain.value.toFixed(2),knob:d.c.dl,btnOn:document.querySelector('.phv .phm[aria-label="AKB-03"] .throw').classList.contains('on')}});
await r.p.mouse.move(box.x+box.width/2,box.y+box.height/2); await r.p.mouse.down(); await sleep(200);
console.log('held',await thr());
// a take lands while the button is held (same effect as Rec ending on its bar line)
await r.ev(()=>{RACK_HOST._dbg().rec.takes.unshift({n:1,name:'Take 1',bars:4,bpm:124,dur:8,stems:[],blob:new Blob(['x'])})});
await sleep(500);
await r.p.mouse.up(); await sleep(500);
console.log('released',await thr(), r.errs);
const z=await thr();ok(!z.thr&&z.send===0&&!z.btnOn,'letting go ends the Throw after a rebuild');
await closeAll();
