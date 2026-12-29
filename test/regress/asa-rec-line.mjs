// ASA-08: REC, a beat queued, a pad tapped on the last step of the playing beat: it must be written in the beat that is heard
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('asaseyeduru'); const f=r.fr('asaseyeduru');
await r.ev(()=>RACK_HOST._dbg().openMachine('asaseyeduru'));
await f.evaluate(async()=>{await AYD.ensureAudio();for(const p of AYD.S().pats){p.tr.forEach(t=>{t.v.fill(0);t.x={}})}AYD.sendPat(0);AYD.sendPat(1);document.querySelector('#bRec').click()});
await r.ev(()=>RACK_HOST._dbg().play()); await sleep(800);
// queue beat 2 as the Beats pads do, then tap the MT pad a step before its bar
const t=await r.ev(()=>{const H=RACK_HOST,c=H.ctx,p=H.map.posAt(c.currentTime);return Math.ceil((p+4)/16)*16});
await f.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Beats').click();
  const pad=document.querySelectorAll('.pad')[1],o={bubbles:true,pointerId:1,pointerType:'mouse'};pad.dispatchEvent(new PointerEvent('pointerdown',o));pad.dispatchEvent(new PointerEvent('pointerup',o));
  [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Sounds').click()});
for(;;){const p=await r.ev(()=>RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime));if(p>=t-0.95)break;await sleep(5)}
const at=await f.evaluate(()=>{const pad=document.querySelectorAll('.pad')[3],b=pad.getBoundingClientRect(),o={bubbles:true,pointerId:2,pointerType:'mouse',clientX:b.x+5,clientY:b.y+b.height/2};
  pad.dispatchEvent(new PointerEvent('pointerdown',o));pad.dispatchEvent(new PointerEvent('pointerup',o));return RACK.posAt(window.parent.RACK_HOST.ctx.currentTime)});
await sleep(1500);
const w=await f.evaluate(()=>AYD.S().pats.slice(0,2).map(p=>p.tr.flatMap((tr,i)=>tr.v.map((v,k)=>v?'sound '+(i+1)+' step '+(k+1):null).filter(Boolean))));
console.log('tapped '+(t-at).toFixed(2)+' steps before the bar; beat 1:',w[0],'beat 2:',w[1]);
ok(w[0].length===1&&!w[1].length,'the tap on the last step of beat 1 is written in beat 1');
await closeAll();
