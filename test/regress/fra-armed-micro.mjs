import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('mframadan'); const f=r.fr('mframadan'); await sleep(800);
const out=await f.evaluate(()=>{
  const run=(arm)=>{const s=engS();s.bpm=120;const p=s.patterns[S.cur];for(const c of p.s)for(const st of c){st.g='r';delete st.lk}
    Object.assign(p.s[0][4],{g:'n',mi:-12,rt:1,cd:'',ch:100,n:0});p.len=16;p.L=[16,16,16,16];p.swing=50;
    const e=ENG.create(48000,{});e.emit=()=>{};e.msg({t:'all',S:s,P:clone(S.P)});e.msg({t:'play',song:false,pat:S.cur});
    const L=new Float32Array(128),R=new Float32Array(128),on=[];const ap=e.apply.bind(e);e.apply=x=>{if(x.k==='on')on.push(+((e.frame-64)/6000).toFixed(2));ap(x)};
    for(let i=0;i<96000*2/128;i++){if(arm&&i===4)e.msg({t:'take',on:true,wait:true});e.process(L,R,128)}return on};
  return{notArmed:run(false),armed:run(true)}});
console.log(JSON.stringify(out));
ok(Math.abs(out.armed[0]-out.notArmed[0])<.05,'a negative-Micro step sounds at the same time whether or not a Take is armed');
await closeAll();
