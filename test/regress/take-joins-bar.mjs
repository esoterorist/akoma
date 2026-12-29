// FRA-64 / AKB-03: Take while the rack plays without the machine starts it at once, off the rack's grid (ANA-12 was fixed for this)
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('mframadan');await r.add('akoben');await r.add('fawohodie');await sleep(5000);
for(const id of ['mframadan','akoben']){
  const f=r.fr(id);await f.evaluate(()=>ensureAudio());await sleep(500);
  await r.ev(()=>{const H=RACK_HOST._dbg();for(const i of ['mframadan','akoben'])H.D[i].c.arm=false;H.D.fawohodie.c.arm=true;document.querySelector('#bPlay').click()});await sleep(1300);
  // click in the middle of a bar: the machine cannot have joined before the next bar line
  await r.p.waitForFunction(()=>{const x=RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime)%16;return x>3&&x<6},null,{polling:20});
  const pos=await r.ev(()=>RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime));
  await f.evaluate(()=>document.querySelector('#bTake').click());await sleep(350);
  const a=await f.evaluate(()=>({st:U.takeSt,playing:!!U.playing}));
  ok(a.st!==2,`${id}: Take pressed at rack 16th ${(pos%16).toFixed(1)} of the bar waits for the bar line (state ${a.st}, 2 = already recording; playing ${a.playing})`);
  await sleep(2800);const b=await f.evaluate(()=>({st:U.takeSt,playing:!!U.playing}));ok(b.st===2&&b.playing,`${id}: the take runs once the machine has come in (state ${b.st})`);
  await f.evaluate(()=>document.querySelector('#bTake').click());await r.ev(()=>document.querySelector('#bStop').click());await sleep(3000);
}
await closeAll();
