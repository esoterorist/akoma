// audio track: with the input open on a chosen device, picking "System input" does nothing
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureCtx();G.addNode('audio1');G.openMachine('audio1')});await r.up(['audio1']);await sleep(800);
const f=r.p.frames().find(f=>f.url().includes('audio.html'));
await f.click('#bIn');await sleep(1500);
const opts=await f.evaluate(()=>[...document.querySelectorAll('#sDev option')].map(o=>o.textContent+'|'+o.value.slice(0,8)));
const last=await f.evaluate(()=>document.querySelector('#sDev').options[document.querySelector('#sDev').options.length-1].value);
await f.selectOption('#sDev',last);await sleep(1500);
const q=()=>f.evaluate(()=>[document.querySelector('#sDev').selectedOptions[0].textContent,document.querySelector('#lIn').textContent]);
const a=await q();await f.selectOption('#sDev','');await sleep(1500);const b=await q();
console.log(opts,'picked device:',a,'then System input:',b,r.errs);
ok(b[0]==='System input'||b[1]!==a[1],'System input switches away from the chosen device');await closeAll();
