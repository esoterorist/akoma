// "Capture into" a scene while a machine is frozen drops that machine from the scene
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
import {setup} from './arranger-lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(500);
await r.ev(()=>RACK_HOST._dbg().setTempo(240));await setup(r,[['A',2,'on']]);
await r.ev(()=>RACK_HOST._dbg().freeze(['dwennimmen']));
for(let i=0;i<100;i++){await sleep(200);if(await r.ev(()=>!RACK_HOST._dbg().FZ.run&&!RACK_HOST.playing))break}
const q=()=>r.ev(()=>({frozen:!!RACK_HOST._dbg().st.fz.dwennimmen,pat:RACK_HOST._dbg().st.arr.scenes.find(s=>s.id==='on').pat}));
const a=await q();
await r.ev(()=>RACK_HOST._dbg().openArr());await sleep(400);
const click=t=>r.ev(t=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&(b.textContent.trim()===t||b.getAttribute('aria-label')===t));b.click()},t);
await click('Scenes');await sleep(400);await click('Edit scene on');await sleep(300);await click('Capture into');await sleep(300);
const b=await q();console.log(JSON.stringify(a),'->',JSON.stringify(b),r.errs);
ok('dwennimmen' in b.pat,'the frozen machine is still in the scene');await closeAll();
