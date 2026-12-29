// FUN-16: choke and decay, queued stop, taps next to sequenced hits, Split's target pads, REC at a pattern change, export swing
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('funtunfunefu'); const f=r.fr('funtunfunefu');

const lv=await f.evaluate(async()=>{
  const sr=48000, b=newBuf(sr*4,1,sr); { const d=b.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.sin(i*2*Math.PI*1000/sr)*.5; }
  S.pads[0]=mkPad('t',b,{lvl:.8,dec:.6,snd:0}); S.pats[0]=newPat(2); S.pats[0].tr[0][0]={v:1,p:1,t:0,r:1}; S.swing=50;
  const run=async second=>{ S.pats[0].tr[0][8]=second?{v:1,p:1,t:0,r:1}:null; const at=8*stepDur(), x=(await bounceSeq(1,0,false)).chs[0];
    return [.3,.6,.9].map(k=>{ let p=0; const a=Math.round(k*at*sr); for(let i=a;i<a+480;i++) p=Math.max(p,Math.abs(x[i])); return p; }); };
  return {one:await run(false), two:await run(true)};
});
ok(lv.one.every((v,i)=>Math.abs(v-lv.two[i])<0.005),'a decaying pad is not lifted back up by the next hit');

const sw=await f.evaluate(async()=>{
  const b=newBuf(2400,1,48000); S.pads[0]=mkPad('t',b,{snd:0}); S.pats[0]=newPat(1); S.pats[0].tr[0][1]={v:1,p:1,t:0,r:1}; S.swing=50;
  const was=[RACK.swing,voice], at=[]; RACK.swing=()=>.4; window.voice=(c,ch,p,t,o)=>{ at.push(t/stepDur()); return was[1](c,ch,p,t,o); };
  await bounceSeq(1,0,false); RACK.swing=was[0]; window.voice=was[1]; return at[0];
});
ok(Math.abs(sw-1.4)<1e-6,'export uses the rack swing (the second 16th lands at '+sw.toFixed(2)+')');

const tap=await f.evaluate(async()=>{
  const b=newBuf(96000,1,48000); S.pads[0]=mkPad('t',b,{snd:0}); const a=audio(), t=a.ctx.currentTime+.5;
  const seq=hit(0,{t}); let stoppedAt=null; const st=seq.s.stop.bind(seq.s); seq.s.stop=w=>{ stoppedAt=w; st(w); };
  const finger=hit(0); const cut=finger.cut; if(typeof kill==='function') kill(seq);   // and REC replacing that step leaves the tap ringing
  return {early:stoppedAt!=null&&stoppedAt>0&&stoppedAt<seq.t, cut, at:seq.t, after:finger.cut};
});
ok(!tap.early&&tap.cut===tap.at,'a tap before a scheduled step is choked by it, not the other way round');
ok(tap.after==null,'a tap recorded over that step is not cut off by it');

const sp=await f.evaluate(async()=>{
  let done; StemSplit.run=src=>new Promise(res=>{ done=()=>res({stems:[0,1,2,3].map(()=>({L:new Float32Array(src.length),R:new Float32Array(src.length)}))}); });
  StemSplit.busy=()=>false; StemSplit.desktop=()=>true; const b=newBuf(2400,1,48000); for(let i=0;i<16;i++) S.pads[i]=mkPad('p'+i,b,{});
  select(0); const p=split(); select(8); done(); await p; return [S.pads[0].name,S.pads[8].name];
});
ok(sp[0]==='p0 drums'&&sp[1]==='p8','Split lands on the pads it was pressed on ('+sp+')');

await f.evaluate(()=>{ const b=newBuf(2400,1,48000), d=b.getChannelData(0); for(let i=0;i<2400;i++) d[i]=Math.sin(i*.4)*.8*(1-i/2400);
  S.pads[0]=mkPad('t',b,{snd:0}); S.pats[0]=newPat(1); S.pats[1]=newPat(1); for(let k=0;k<8;k++) S.pats[0].tr[0][k]={v:1,p:1,t:0,r:1}; S.pat=0; S.swing=50; S.fx.echo=0; S.fx.space=0; });
await r.tap(['funtunfunefu']);
await r.ev(()=>RACK_HOST._dbg().play()); await sleep(1500);
const stopP=await r.ev(()=>{const H=RACK_HOST._dbg(), d=H.D.funtunfunefu; H.launch(d); return d.q&&d.q.p;});
await sleep(3500);
const ons=(await r.ons('funtunfunefu',0.02,0.04)).map(p=>Math.round(p));
ok(ons.includes(stopP-1),'the last 16th before a queued stop sounds (stop at '+stopP+', last heard '+ons[ons.length-1]+')');

await r.ev(()=>RACK_HOST._dbg().play()); await sleep(300);
await r.ev(()=>{const H=RACK_HOST._dbg(), d=H.D.funtunfunefu; if(!d.adapter.playing()) H.launch(d);}); await sleep(2500);
const rec=await f.evaluate(async()=>{ S.pats[0]=newPat(1); S.pats[1]=newPat(1); S.pat=0; S.rec=true; S.next=1;
  while(S.pat!==1) await new Promise(r=>setTimeout(r,3)); await new Promise(r=>setTimeout(r,10)); recWrite(5,0);
  const at=p=>S.pats[p].tr[5].filter(Boolean).length; return {inA:at(0),inB:at(1)}; });
ok(rec.inA===1&&!rec.inB,'REC just before a queued pattern writes into the pattern that is heard '+JSON.stringify(rec));
ok(await f.evaluate(()=>{ const i=0, t=audio().ctx.currentTime+1; S.last[i]=null; S.pads[i]=mkPad('t',newBuf(24000,1,48000),{snd:0});
  const w=hit(i,{t}), v=hit(i,{t:t+.05}), first=w.cut===v.t; kill(v); choke(w,t+.08); return first&&w.cut===t+.08||JSON.stringify([first,w.cut-t,w.dur,v.t-t]); })===true,'a voice given back by a dropped hit can be choked again');
await closeAll();
