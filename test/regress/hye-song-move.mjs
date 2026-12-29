// HWN-MX: moving a song row up while the song plays leaves the position on the row number, not on the playing row
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs'
const r=await rack(NEW); await r.add('hyewonhye')
await r.ev(()=>{const G=RACK_HOST._dbg();G.D.hyewonhye.c.arm=true;G.openMachine('hyewonhye')}); await sleep(700)
const f=r.fr('hyewonhye')
await f.evaluate(()=>{for(const i of [1,2])S.patterns[i]=clone(S.patterns[0]);S.song=[{p:0,r:1},{p:1,r:4},{p:2,r:1}];S.songMode=true})
await r.p.click('#bPlay'); await sleep(900)
const o=await f.evaluate(()=>{seq.songPos=1;seq.songRep=0;seq.pi=1   // the song is in the first of row 2's four repeats (pattern A02)
  S.view='song';renderDeck();document.querySelectorAll('.songrow')[1].querySelector('.subbar:last-child button:first-child').click()  // its ↑
  return {next:seq.o.nextPattern(seq),pos:seq.songPos}})
ok(o.next===1,'the moved row keeps playing its repeats (A02 = 1), got '+JSON.stringify(o))
await r.p.click('#bStop'); await closeAll()
