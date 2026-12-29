// NKN-08: odd-length loops to a track, takes after a tempo change, Rec while joining, pad hits next to trigs and pattern switches, early micro-timing
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('nkonsonkonson'); const f=r.fr('nkonsonkonson'); await sleep(2500);
await f.evaluate(async()=>{ ensureCtx(); await G.ready; });

const t=await f.evaluate(()=>{ const sr=S.ctx.sampleRate, n=Math.round(3*barDur()*sr), bpm=S.bpm;
  S.take={state:'done',chunks:[{L:new Float32Array(n),R:new Float32Array(n)}]}; finishTake(); setBpm(150);
  document.querySelector('#takes [data-a=l1]').click(); const lane={sec:S.lanes[0].buf.duration,want:n/sr,bpm:S.lanes[0].bpm,was:bpm}; setBpm(bpm); return lane; });
ok(Math.abs(t.sec-t.want)<0.01&&Math.abs(t.bpm-t.was)<0.5,'a take loaded after a tempo change keeps its whole length and tempo');
const alive=await f.evaluate(async()=>{ setTab('sound'); S.lanes[0].bars=6; laneAction(0,'trk'); await new Promise(r=>setTimeout(r,500)); dirty.lanes=true; await new Promise(r=>setTimeout(r,500));
  return {draws:!dirty.lanes,kept:fixTrackPat(tpat()).scale===tpat().scale,sc:tpat().scale}; });
ok(alive.draws&&alive.kept,'a 6 bar loop sent to a track keeps the screen drawing and its speed '+JSON.stringify(alive));

const m=await f.evaluate(async()=>{ S.tracks[0].p.mono=true; const t=S.ctx.currentTime+0.5;
  trigger(0,t,{vel:1,lk:null,slice:0,stepIdx:0}); const seq=VO[0]; let stopped=null; const st=seq.src.stop.bind(seq.src); seq.src.stop=w=>{ stopped=w; st(w); };
  padHit(0,0.9); return {early:stopped!=null&&stopped<seq.t}; });
ok(!m.early,'a pad hit does not silence the mono trig scheduled after it');

await f.evaluate(()=>{ S.pats[0]=newPat(); S.pats[1]=newPat(); S.pat=0; });
await r.ev(()=>RACK_HOST._dbg().play()); await sleep(800);
await f.evaluate(()=>stop()); await r.ev(()=>{const H=RACK_HOST._dbg(), d=H.D.nkonsonkonson; if(d.adapter.playing()) H.launch(d);}); await sleep(2500);
await f.evaluate(()=>laneAction(1,'rec')); await sleep(3000);
ok(await f.evaluate(()=>T.running&&!!(S.lanes[1].pend||S.lanes[1].buf)),'Rec pressed while joining a playing rack records');
await f.evaluate(()=>{ S.lanes[1].pend=null; });

const p=await f.evaluate(async()=>{ S.pats[0]=newPat(); S.pats[1]=newPat(); S.rec=true; S.queued=1;
  while(S.pat!==1) await new Promise(r=>setTimeout(r,3)); await new Promise(r=>setTimeout(r,10)); padHit(0,0.9); S.rec=false;
  const at=i=>S.pats[i].tr[0].steps.filter(s=>s.on).length; return {inA:at(0),inB:at(1)}; });
ok(p.inA===1&&!p.inB,'REC on the last step before a queued pattern writes into the one heard '+JSON.stringify(p));

await f.evaluate(()=>setBpm(70)); await sleep(500);
const mi=await f.evaluate(async()=>{ S.pats[0]=newPat(); S.pats[1]=newPat(); const s=S.pats[1].tr[0].steps[0]; s.on=true; s.micro=-23; S.pat=0;
  let got=null; const real=trigger; window.trigger=(ti,t,o)=>{ if(S.pat===1&&got==null) got=t; return real(ti,t,o); }; S.queued=1;
  for(let i=0;i<900&&got==null;i++) await new Promise(r=>setTimeout(r,10)); window.trigger=real;
  return (got-T.barT.get(T.patStart/16))/stepDur(); });
ok(Math.abs(mi+23/24)<0.05,'an early first step of the next pattern plays early ('+mi.toFixed(2)+' steps)');
ok(await f.evaluate(()=>{ const p=newPat(); p.tr[2].eu={p:5,r:2}; p.tr[2].scale=1.5; const q=fixPat(JSON.parse(JSON.stringify(p))).tr[2]; return q.eu.p===5&&q.eu.r===2&&q.scale===1.5; }),'Euclid settings and an odd track speed survive a save');
await closeAll();
