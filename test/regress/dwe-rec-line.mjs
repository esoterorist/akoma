// DWE-09: REC, queued pattern, pad played within half a step before the bar
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('dwennimmen'); const f=r.fr('dwennimmen');
await r.ev(()=>RACK_HOST._dbg().openMachine('dwennimmen'));
await f.evaluate(async()=>{await ensureAudio();for(const p of S.patterns)for(const t of p.tracks)t.steps.fill(null);S.songMode=false;U.rec=true;renderTransport()});
for(const lead of [0.95,0.12]){
await f.evaluate(()=>{for(const p of S.patterns)for(const t of p.tracks)t.steps.fill(null);S.cur=0;renderAll()});
await r.ev(()=>RACK_HOST._dbg().play()); await sleep(800);
await f.evaluate(()=>{A.clock.queued=1});
const t=await r.ev(()=>{const H=RACK_HOST;return Math.ceil((H.map.posAt(H.ctx.currentTime)+4)/16)*16});
for(;;){const p=await r.ev(()=>RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime));if(p>=t-lead)break;await sleep(3)}
const x=await f.evaluate(async()=>{await audition(3,.9);return [RACK.posAt(A.ctx.currentTime-(A.ctx.outputLatency||0)),S.cur,A.clock.pat]});
await sleep(1200);
const w=await f.evaluate(()=>S.patterns.slice(0,2).map(p=>p.tracks[3].steps.map((s,i)=>s?i+1:0).filter(Boolean)));
console.log(lead,'heard',(t-x[0]).toFixed(2),'before bar; view',x[1],'clock',x[2],'pattern1',w[0],'pattern2',w[1]);
if(lead<.5) ok(w[1].includes(1)&&!w[0].includes(1),'a pad played just ahead of the queued downbeat lands on step 1 of the new pattern');
await r.ev(()=>RACK_HOST._dbg().stop()); await sleep(500)}
await closeAll();
