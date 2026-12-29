// ABU-67: Undo after a kit leaves the undone kit's name and description on the panel
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('abusuapa'); const f=r.fr('abusuapa');
const read=()=>f.evaluate(()=>[document.querySelector('#kName').textContent,document.querySelector('#born').textContent]);
const a=await read();
await f.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(b=>b.textContent==='Acid house');b[b.length-1].click()});
const b=await read(); await f.evaluate(()=>document.querySelector('#bUndo').click()); const c=await read();
console.log(a,b,c);
ok(JSON.stringify(a)===JSON.stringify(c),'Undo after a kit brings the kit name and line back');
await closeAll();
