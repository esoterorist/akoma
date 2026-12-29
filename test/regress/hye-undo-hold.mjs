// HWN-MX: Undo of a step edit made under an earlier Kit Lock replaces the kit that is held now
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs'
const r=await rack(NEW); await r.add('hyewonhye')
await r.ev(()=>{const G=RACK_HOST._dbg();G.openMachine('hyewonhye')}); await sleep(700)
const f=r.fr('hyewonhye')
const lockBtn=()=>f.evaluate(()=>{S.view='master';renderDeck();[...document.querySelectorAll('button')].find(b=>b.textContent==='KIT LOCK').click()})
await f.evaluate(()=>{S.pi=0;pat(0).sounds[0].level=.2;pat(1).sounds[0].level=.8})
await lockBtn()                                            // lock on A01's kit
await f.evaluate(()=>{commit();pat().tracks[0].steps[2].on=1})   // a step edit (tapStep does the same)
await lockBtn()                                            // lock off
await f.evaluate(()=>{S.pi=1;applyFx()}); await lockBtn()  // on A02, lock its kit
const before=await f.evaluate(()=>editKit()[0].level)
await f.evaluate(()=>undo())
const after=await f.evaluate(()=>editKit()[0].level)
ok(before===.8&&after===.8,'Undo of a step on A01 leaves the held kit of A02 alone: '+before+' -> '+after)
await closeAll()
