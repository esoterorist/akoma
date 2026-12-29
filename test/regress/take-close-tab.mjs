// Closing or reloading the tab lost every take that was not downloaded, without a word
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);let asked=0;r.p.on('dialog',d=>{if(d.type()==='beforeunload')asked++;d.dismiss().catch(()=>{})});
await r.add('akoben');await r.p.mouse.click(5,5);
const leave=async()=>{asked=0;r.p.close({runBeforeUnload:true}).catch(()=>{});await sleep(1500);return asked};
await r.ev(()=>{const G=RACK_HOST._dbg();document.querySelector('#bRec').click();if(!RACK_HOST.playing)G.play()});await sleep(4000);
ok(await leave()===1,'the browser asks while a take records');
await r.ev(()=>{document.querySelector('#bRec').click()});await sleep(4500);await r.ev(()=>RACK_HOST._dbg().stop());await sleep(1500);
ok(await leave()===1,'and while a take is not downloaded');
await Promise.all([r.p.waitForEvent('download',{timeout:15000}),r.ev(()=>{const b=[...document.querySelectorAll('.takes button')].find(b=>/download|save|\.zip|\.wav/i.test(b.textContent+b.title));b.click()})]);await sleep(500);
ok(await leave()===0,'not once it is downloaded: the tab closes');
await closeAll();
