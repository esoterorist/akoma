// shortening (or duplicating / moving) a section leaves two clips of one track on top of each other: both play
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
import {setup,wav} from './arranger-lib.mjs';
const r=await rack(NEW);await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureCtx();G.addNode('audio1')});await r.up(['audio1']);
await setup(r,[['A',8,'off'],['B',8,'off']]);await sleep(800);
await r.ev(async w=>{const G=RACK_HOST._dbg(),f=eval(w);await G.clipImport('audio1',f(2),1,64);await G.clipImport('audio1',f(2),1,128)},wav);
const q=()=>r.ev(()=>{const G=RACK_HOST._dbg(),L=G.secL();return G.st.arr.clips.map(c=>{const k=G.st.arr.secs.findIndex(s=>s.id===c.s);return [L[k]+c.at,L[k]+c.at+c.len]})});
const a=await q();
await r.ev(()=>RACK_HOST._dbg().openArr());await sleep(500);
await r.ev(()=>document.querySelector('#tl button.sh').click());await sleep(300);
await r.ev(()=>[...document.querySelectorAll('#pick [aria-label="Length in bars"] button')].find(b=>b.textContent==='4').click());await sleep(300);
const b=await q();
await r.ev(()=>{const G=RACK_HOST._dbg();G.st.arr.sel=1;G.st.arr.on=true;G.play()});await sleep(1500);
const n=await r.ev(()=>RACK_HOST._dbg().CLP.on.size);
console.log('before',JSON.stringify(a),'after',JSON.stringify(b),'clip players sounding:',n,r.errs);
ok(n<2,'one clip of a track plays at a time');await closeAll();
