// FRA-64: negative Micro on step 1 drops that note from the exported MIDI and from a take's MIDI
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('mframadan');await sleep(1500);const f=r.fr('mframadan');
for(const mi of [0,-6]){
  const res=await f.evaluate(async mi=>{
    const s=engS();s.bpm=120;const p=s.patterns[0];for(const l of p.s)for(const x of l){x.g='r';x.mi=0;x.lk=null}
    for(const i of [0,8]){p.s[0][i].g='n';p.s[0][i].mi=i?0:mi;p.s[0][i].ch=100;p.s[0][i].cd=''}p.len=16;p.L=[16,16,16,16];s.chain=[];
    const sr=48000,frames=sr*2;
    const J={S:s,P:clone(S.P),reels:RD.slice(),live:null,sr,frames,song:false,pat:0,tail:'cut',pre:0,bpm:120,log:true};
    const first=r=>r.ev.some(e=>e.k==='on'&&e.p-r.base16<1);/* the note of step 1, at the very start */
    const a=first(await renderJob(J)), b=first(await renderJob(Object.assign({},J,{pre:frames})));
    // live take started from stop
    const E=ENG.create(sr,{});let log=null;E.emit=m=>{if(m.t==='takeEnd')log=m.log};E.cf=0;E.msg({t:'all',S:clone(s),P:clone(S.P)});E.msg({t:'take',on:true});
    const L=new Float32Array(128),R=new Float32Array(128);const run=n=>{for(let i=0;i<n;i+=128)E.process(L,R,128)};
    run(sr);E.msg({t:'take',on:false});run(sr*2);
    return{a,b,t:log.some(e=>e[1]===1&&e[0]<6000)}},mi);
  ok(res.a,`micro ${mi}: pattern export MIDI has the step 1 note`);
  ok(res.b,`micro ${mi}: seamless-loop export MIDI has the step 1 note`);
  ok(res.t,`micro ${mi}: take MIDI (started from stop) has the step 1 note`);
}
await closeAll();
