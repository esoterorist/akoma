// FRA-64: a Take ended just before the bar line runs a whole extra bar when the next downbeat has negative Micro
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('mframadan');await sleep(1500);const f=r.fr('mframadan');
for(const mi of [0,-12]){
  const bars=await f.evaluate(mi=>{
    const s=engS();s.bpm=120;const p=s.patterns[0];for(const l of p.s)for(const x of l){x.g='r';x.mi=0;x.lk=null}
    p.s[0][0].g='n';p.s[0][0].mi=mi;p.len=16;p.L=[16,16,16,16];s.chain=[];
    const sr=48000,E=ENG.create(sr,{});let len=0;E.emit=m=>{if(m.t==='takeEnd')len=m.len};E.cf=0;E.msg({t:'all',S:clone(s),P:clone(S.P)});E.msg({t:'take',on:true});
    const L=new Float32Array(128),R=new Float32Array(128);const to=fr=>{while(E.frame<fr)E.process(L,R,128)};
    to(sr*2-2000);/* Take pressed again 40 ms before the end of bar 1 */E.msg({t:'take',on:false});to(sr*6);
    return len/(sr*2)},mi);
  ok(Math.round(bars)===1,`downbeat micro ${mi}: take ended 40 ms before the bar line is 1 bar (${bars.toFixed(2)})`);
}
// AKB-03 and ANA-12 work a step ahead: Take ended, or armed, within the last step before a bar line still uses that line
await r.add('akoben','ananse');await sleep(1500);
for(const id of ['akoben','ananse']){
  const o=await r.fr(id).evaluate(()=>{const s=engS();s.bpm=120;const sr=48000,run=(on,off)=>{const E=ENG.create(sr,{});let len=0,at=null;E.emit=m=>{if(m.t==='takeEnd')len=m.len;if(m.t==='takeStart')at=E.take.startF};E.cf=0;
    E.msg({t:'all',S:clone(s),P:clone(S.P)});const L=new Float32Array(128),R=new Float32Array(128),to=fr=>{while(E.frame<fr)E.process(L,R,128)};
    if(on)E.msg({t:'play',pat:0});to(on);E.msg({t:'take',on:true});to(off);E.msg({t:'take',on:false});to(sr*9);return{bars:+(len/(sr*2)).toFixed(2),at}};
    return{end:run(0,sr*2-2000),arm:run(sr*2-2000,sr*3)}});
  ok(o.end.bars===1&&o.arm.bars===1&&Math.abs(o.arm.at-96000)<600,id+': a Take ended or armed 40 ms before a bar line uses that line '+JSON.stringify(o));
}
await closeAll();
