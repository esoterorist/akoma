// HWN-MX: a project saved with Kit Lock off, loaded while Kit Lock is on, is played with the old held kit
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs'
const r=await rack(NEW); await r.add('hyewonhye')
await r.ev(()=>{const G=RACK_HOST._dbg();G.openMachine('hyewonhye')}); await sleep(700)
const f=r.fr('hyewonhye')
const lockBtn=()=>f.evaluate(()=>{S.view='master';renderDeck();[...document.querySelectorAll('button')].find(b=>b.textContent==='KIT LOCK').click()})
// the file, exactly as SAVE PROJECT .JSON writes it with Kit Lock off (no "set" block); its kick level is .9
const file=await f.evaluate(()=>{const p=S.patterns.map(serPattern);p[0]=JSON.parse(JSON.stringify(p[0]));p[0].sounds[0].level=.9;return JSON.stringify({v:1,patterns:p,pi:0,bank:0,bpm:128,song:S.song,master:S.master})})
await f.evaluate(()=>{pat(0).sounds[0].level=.11}); await lockBtn()
await f.locator('#fileIn').setInputFiles({name:'p.json',mimeType:'application/json',buffer:Buffer.from(file)}); await sleep(600)
const o=await f.evaluate(()=>({lock:S.kitLock,heard:editKit()[0].level,project:pat().sounds[0].level}))
ok(o.heard===.9,'the loaded project is heard with its own kit '+JSON.stringify(o))
await closeAll()
