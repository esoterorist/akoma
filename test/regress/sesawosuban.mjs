// Sesa Wo Suban: Stop before a queued start lands stops the clock
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs'
const r=await rack(NEW); await r.add('sesawosuban')
await r.ev(()=>{const G=RACK_HOST._dbg();G.D.sesawosuban.c.arm=true;G.openMachine('sesawosuban')})
await r.p.click('#bPlay'); await sleep(2000); await r.p.click('#bStop'); await sleep(600)
await r.p.evaluate(async()=>{document.querySelector('#bPlay').click();await new Promise(r=>setTimeout(r,60));document.querySelector('#bStop').click()})
await sleep(2000)
const pl=await r.fr('sesawosuban').evaluate(()=>!!(U.vu&&U.vu.pl))
ok(!pl,'the engine is stopped after Stop right after Play')
await closeAll()
