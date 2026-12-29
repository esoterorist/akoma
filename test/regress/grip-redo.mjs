// a tap on a section's resize grip (no change) throws away the redo history
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.ev(()=>RACK_HOST._dbg().openArr());await sleep(600);
const bt=s=>r.ev(s=>[...document.querySelectorAll('#atb button')].find(b=>b.textContent.trim()===s||b.getAttribute('aria-label')===s).click(),s);
await bt('+ Section');await sleep(200);await bt('Undo');await sleep(300);
const dis=()=>r.ev(()=>document.querySelector('#atb [aria-label="Redo"]').disabled);
const a=await dis();const g=await r.p.$('#tl .sh .grip');await g.click();await sleep(300);const c=await dis();
console.log('redo disabled: before tap',a,'after tap',c,r.errs);ok(!c,'redo is still there');await closeAll();
