import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
// 101 powered off, removed, added again: its channel stays switched off
const r=await rack(NEW);
await r.add('101'); await sleep(1500);
const f=r.fr('101');
await f.evaluate(()=>{unlock();power()});await sleep(300);
const off=await r.ev(()=>RACK_HOST._dbg().D['101'].ch.pwr.gain.value);
await r.ev(()=>RACK_HOST._dbg().removeNode('101')); await sleep(300);
await r.add('101'); await sleep(2000);
await r.fr('101').evaluate(()=>unlock()); await sleep(300);
const o=await r.ev(()=>{const c=RACK_HOST._dbg().D['101'].ch;return{pw:c.pw,gain:c.pwr.gain.value}});
const led=await r.fr('101').evaluate(()=>document.querySelector('#pled').classList.contains('on'));
console.log({off,...o,led},r.errs);
ok(o.pw===1&&o.gain>0.9,'re-added 101 is audible');
await closeAll();
