// MMD-02: Stop before a queued start, and what Undo may and may not put back
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs'
const r=await rack(NEW); await r.add('mmeredane')
await r.ev(()=>{const G=RACK_HOST._dbg();G.D.mmeredane.c.arm=true;G.openMachine('mmeredane')})
const f=r.fr('mmeredane')
// Play then Stop before bar 1
await r.p.click('#bPlay'); await sleep(1500); await r.p.click('#bStop'); await sleep(600)
await r.p.evaluate(async()=>{document.querySelector('#bPlay').click();await new Promise(r=>setTimeout(r,60));document.querySelector('#bStop').click()})
await sleep(2000)
ok(await f.evaluate(()=>U.sqI==null),'the sequencer is stopped after Stop right after Play')
// undo after a queued pattern switch
await r.p.click('#bPlay'); await sleep(1000)
await f.evaluate(()=>{snap();pat().st[0][3].on=1;sqSend(true)});
const sw=await f.evaluate(async()=>{U.cue=1;send({t:'cue',i:1});const t=Date.now();while(S.sq.cur!==1&&Date.now()-t<8000)await new Promise(r=>setTimeout(r,100));document.querySelector('#bUndo').click();await new Promise(r=>setTimeout(r,500));return {cur:S.sq.cur,sounding:U.sqI!=null,step:S.sq.pats[0].st[0][3].on}})
ok(sw.cur===1&&sw.step===0,'undo takes the step back and the panel stays on the playing pattern '+JSON.stringify(sw))
await r.p.click('#bStop'); await sleep(500)
// undo leaves mute, volume and split alone, and brings the kit name back
const u=await f.evaluate(()=>{S.name='Disco toms';syncAll();snap();pat().st[0][5].on=1;
  muteB[0].click();const v=document.querySelector('#vol');v.value=.3;v.oninput();P.split='both';changed();
  document.querySelector('#bUndo').click();const a={mute:P.mute[0],vol:P.vol,split:P.split,step:pat().st[0][5].on}
  ;[...document.querySelectorAll('#kits button')][1].click();document.querySelector('#bUndo').click();a.name=S.name;return a})
ok(u.step===0&&u.mute===1&&u.vol===.3&&u.split==='both','undo removes the step only '+JSON.stringify(u))
ok(u.name==='Disco toms','undo after a kit click restores the name that was there before: "'+u.name+'"')
await closeAll()
