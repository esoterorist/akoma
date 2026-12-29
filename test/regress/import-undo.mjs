// undo while an audio file is still decoding: the import says it worked, but the clip is lost
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
import {setup,wav} from './arranger-lib.mjs';
const r=await rack(NEW);await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureCtx();G.addNode('audio1')});await r.up(['audio1']);
await setup(r,[['A',8,'off'],['B',8,'off']]);await sleep(800);
await r.ev(()=>RACK_HOST._dbg().openArr());await sleep(500);
await r.ev(()=>[...document.querySelectorAll('#atb button')].find(b=>b.textContent==='+ Section').click());await sleep(300);
const res=await r.ev(async w=>{const G=RACK_HOST._dbg(),p=G.clipImport('audio1',eval(w)(120),-1,0);document.querySelector('#atb [aria-label="Undo"]').click();const okk=await p;return {returned:okk,clips:G.st.arr.clips.length,secs:G.st.arr.secs.length}},wav);
console.log(JSON.stringify(res),r.errs);ok(!res.returned||res.clips===1,'the imported clip is in the song');await closeAll();
