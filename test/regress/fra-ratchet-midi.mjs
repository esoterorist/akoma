import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('mframadan'); const f=r.fr('mframadan'); await sleep(1000);
const out=await f.evaluate(async()=>{
  const P=clone(S.P), base=engS();
  const mk=(mi,rt)=>{const s=clone(base);const p=s.patterns[s.cur===undefined?0:S.cur];for(const c of p.s)for(const st of c){st.g='r';delete st.lk}
    Object.assign(p.s[0][0],{g:'n',mi,rt,cd:'',ch:100,n:0});Object.assign(p.s[0][8],{g:'n',mi:0,rt:1,cd:'',ch:100,n:2});p.len=16;p.L=[16,16,16,16];p.swing=50;return s};
  const sr=48000,frames=Math.round(16*sr*60/120/4);
  const res={g:S.patterns[S.cur].s[0][0].g};
  for(const [name,mi,rt,tail,pre] of [['plain0',0,4,'cut',0],['early',-12,4,'cut',0],['earlyloop',-12,4,'cut',frames],['early1ring',-12,1,'ring',0],['zeroring',0,1,'ring',0]]){
    const s=mk(mi,rt);s.bpm=120;
    const j=await renderJob({S:s,P,reels:RD.slice(),live:null,sr,frames,song:false,pat:S.cur,tail,pre,bpm:120,log:true,o:{}});
    const step=sr*60/120/4;
    res[name]={ev:j.ev.filter(e=>e.k==='on').map(e=>+(e.p-j.base16).toFixed(2)),len:j.L.length,endPk:0};
    if(tail==='ring'){let pk=0;for(let i=frames+sr*1|0;i<j.L.length;i++)pk=Math.max(pk,Math.abs(j.L[i]));res[name].afterS=+(j.L.length/sr).toFixed(2);res[name].rms=[];for(let t=0;t<j.L.length;t+=sr/4){let e=0;for(let i=t;i<Math.min(j.L.length,t+sr/4);i++)e+=j.L[i]*j.L[i];res[name].rms.push(+Math.sqrt(e/(sr/4)).toFixed(3))}}
  }
  return res});
console.log(JSON.stringify({plain:out.plain0.ev,earlyCut:out.early.ev,earlyLoop:out.earlyloop.ev}));
ok(out.earlyloop.ev.length===out.plain0.ev.length,'loop export MIDI keeps every ratchet hit of a step 1 with Micro -12 (4 ratchets + step 9)');
await closeAll();
