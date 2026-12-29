// Loading a project or resetting one machine leaves the rack's tempo alone
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('akoben','ananse','mframadan','dwennimmen','hyewonhye','nkonsonkonson');await sleep(5000);
await r.ev(()=>RACK_HOST.localTempo('akoben',97));await sleep(600);
const bpm=()=>r.ev(()=>RACK_HOST.bpm);
const step=async(id,what,fn)=>{await r.fr(id).evaluate(fn);await sleep(900);const b=await bpm();if(!ok(b===97,id+' '+what+': the rack stays at 97 ('+b+')')){await r.ev(()=>RACK_HOST.localTempo('akoben',97));await sleep(600)}};
const load=()=>{const s=clone(S);s.bpm=150;const dt=new DataTransfer();dt.items.add(new File([JSON.stringify({state:s})],'p.json'));const i=[...document.querySelectorAll('input[type=file]')].find(x=>/json/.test(x.accept));i.files=dt.files;i.dispatchEvent(new Event('change'))};
for(const id of['akoben','ananse','mframadan'])await step(id,'project loaded',load);
for(const id of['akoben','ananse'])await step(id,'reset',()=>{resetDemo();resetDemo()});
await step('dwennimmen','reset',()=>{resetAll();resetAll()});
await step('hyewonhye','project loaded',()=>{const o=JSON.parse(localStorage.getItem(STORE));o.bpm=150;applyProject(o)});
await step('nkonsonkonson','project loaded',()=>applyState(Object.assign(serial(),{bpm:150}),{}));
await closeAll();
