// AKB-03 / ANA-12 pattern export ignores the rack swing and the rack key
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('akoben','ananse');
await r.ev(()=>{const i=document.querySelector('#clk-swing')||[...document.querySelectorAll('input[type=range]')].find(x=>x.id==='clk-swing');i.value=66;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))});
// the Clock's key: switch it on and choose D (two up from the machines' own C/A)
const key=await r.ev(()=>{const sel=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>/free/i.test(o.textContent)));if(!sel)return null;const o=[...sel.options].find(o=>o.textContent.trim()==='D')||sel.options[3];sel.value=o.value;sel.dispatchEvent(new Event('change',{bubbles:true}));return{key:o.textContent,info:RACK_HOST.keyInfo()}});
console.log('rack key',JSON.stringify(key));await sleep(800);
for(const id of ['akoben','ananse']){const o=await r.fr(id).evaluate(async()=>{const got={sw:RACK.swing(),km:!!(window.RKM&&RKM.tab)};const R=window.renderJob;
  window.renderJob=async(J,p)=>{const C=ENG.create;ENG.create=(...a)=>{const e=C.apply(ENG,a);got.e=e;return e};const res=await R(J,p);ENG.create=C;got.rsw=got.e.rsw||0;got.hasKm=!!got.e.km;delete got.e;return res};
  A.dl={save:async()=>{}};await exportPattern();return got});
  console.log(id,o);ok(o.rsw===o.sw,id+': the export engine swings '+o.rsw+', live '+o.sw);ok(o.hasKm===o.km,id+': export '+(o.hasKm?'has':'lacks')+' the rack key map that live playback uses')}
await closeAll();
