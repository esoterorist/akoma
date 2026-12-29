// SH-101 Rec bars: the looped take's tail holds only echo and release (not the next pass), and it starts on step 1 with the rack stopped
import fs from 'fs';
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const ROOT=NEW===8766?'/tmp/base':new URL('../..',import.meta.url).pathname;
const s=fs.readFileSync(ROOT+'/dev/101.html','utf8');
const {Core,DEF}=new Function(s.slice(s.indexOf('class Core{'),s.indexOf('const WORKLET_TAIL='))+s.slice(s.indexOf('const DEF={'),s.indexOf('const PERF='))+';return {Core,DEF}')();
const sr=48000,L=new Float32Array(128);
const mk=(p,steps)=>{const c=new Core(sr);c.got=null;c.ticks=[];c.emit=m=>{if(m.t==='rd')c.got=m};c.cf=0;
  c.msg({t:'all',p:{...DEF,rate:(120-40)/260,...p}});c.msg({t:'seq',pats:[{s:steps,a:[],l:[]}],cur:0});return c};
const go=(c,n)=>{for(let i=0;i<n;i+=128){c.render(L,L,128);c.cf+=128}};
const rms=(x,a,b)=>{let e=0;for(let i=a;i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a))};
const line=[45,null,null,null,48,null,null,null,50,null,null,null,52,null,null,null];
for(const echo of[0,.6]){
  const c=mk({echo},line);c.msg({t:'mode',m:2});c.msg({t:'rec',bars:2,tail:true});go(c,sr*4);
  const t0=process.hrtime.bigint();go(c,sr);const ms=Number(process.hrtime.bigint()-t0)/1e6;go(c,sr*2);
  const {data,len}=c.got||{};if(!ok(c.got&&data.length===len+2*sr,'take and its 2 s tail arrive (echo '+echo+')'))continue;
  const next=rms(data,len+sr/2,len+sr),first=rms(data,0,sr/2);
  if(!echo)ok(next<first*.05,'no next pass in the tail: rms '+next.toFixed(4)+' against '+first.toFixed(3)+' in bar 1');
  else ok(rms(data,len,len+sr/2)>.005,'the echo still rings into the tail');
  ok(ms<500,'the second after the bar line renders fast enough: '+ms.toFixed(0)+' ms')}
{ // rack stopped: its free grid ticks every 6000 frames
  const c=mk({},[45,null,null,null]);c.msg({t:'rk',a:1,f:0,n:0,s:6000,q:[]});c.msg({t:'mode',m:2});go(c,6000*5+3000);
  const t0=c.tick.bind(c);let at=null;c.tick=()=>{t0();if(at==null&&c.capArm===2)at=[c.capI+(c.now-c.cf),c.si]};
  c.msg({t:'rec',bars:1,tail:true});go(c,sr*5);
  ok(at&&Math.abs(at[0])<=1&&at[1]===0,'rack stopped: step 1 is at the start of the take (step '+(at&&at[1]+1)+' at frame '+(at&&at[0])+')');
  ok(c.got&&c.got.len===96000,'and the take is exactly one bar')}
{ // the same in the real worklet: a one-bar take in the rack, stopped
  const r=await rack(NEW); await r.add('101'); const f=r.fr('101');
  await f.evaluate(()=>{P.mode=2;send({t:'mode',m:2});pats[pcur].s=[45,null,48,null];seq=pats[pcur].s;sendSeq();P.bars=0;recBars()});await sleep(6000);
  const t=await f.evaluate(()=>takes[0]&&{n:takes[0].data.length/takes[0].sr,bpm:takes[0].bpm,pk:takes[0].peak,state:bx.state});
  ok(t&&t.state===0&&Math.abs(t.n-240/t.bpm)<.01&&t.pk>.01,'Rec bars in the worklet delivers a one-bar take: '+JSON.stringify(t));
  // a sequence of rests, rack stopped: the rack must not put the page to sleep half way
  await f.evaluate(()=>{ui.play=false;send({t:'mode',m:0});pats[pcur].s=[null,null,null,null];seq=pats[pcur].s;sendSeq();P.mode=2;send({t:'mode',m:2});window.__n=takeNo});await sleep(7000);
  await f.evaluate(()=>{P.bars=2;recBars()});await sleep(300);const s0=await f.evaluate(()=>bx.state);await sleep(12000);
  const s1=await f.evaluate(()=>({state:bx.state,got:takeNo-window.__n,armed:P.mode}));ok(s0!==2||s1.got===1&&s1.state===0,'Rec bars on a silent sequence finishes ('+s0+' '+JSON.stringify(s1)+')')}
await closeAll();
