// more than 64 scenes can be made; a reload silently drops them and the sections that play them
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.ev(()=>RACK_HOST._dbg().openArr());await sleep(500);
const b=t=>`[...document.querySelectorAll('#atb button')].find(b=>b.textContent.trim()==='${t}')`;
await r.ev(()=>[...document.querySelectorAll('#atb button')].find(b=>b.textContent.trim()==='Scenes').click());await sleep(200);
await r.ev(()=>{const add=[...document.querySelectorAll('#atb button')].find(b=>b.textContent.trim()==='+ Scene');for(let i=0;i<65;i++)add.click()});await sleep(800);
const n=await r.ev(()=>RACK_HOST._dbg().st.arr.scenes.length);
await r.p.reload();await sleep(2500);
const m=await r.ev(()=>RACK_HOST._dbg().st.arr.scenes.length);
console.log('scenes before reload',n,'after',m,r.errs);ok(n===m,'every scene survives a reload');await closeAll();
