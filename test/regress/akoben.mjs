// AKB-03: a saved take matches what was played; latched Half/Repeat restart with the line; a held key is let go after an octave change; Undo covers every pattern edit
import fs from 'fs';
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const ROOT=NEW===8766?'/tmp/base':new URL('../..',import.meta.url).pathname;
const src=fs.readFileSync(ROOT+'/dev/akoben.html','utf8');
const {ENG,starterPatterns,clone}=new Function(src.slice(src.indexOf('function AKB_ENGINE(){'),src.indexOf('/* ===================== app ====================='))+';return {ENG:AKB_ENGINE(),starterPatterns,clone}')();
const sr=48000,pats=starterPatterns();
const mk=()=>{const e=ENG.create(sr,{}),out=[];e.emit=m=>out.push(m.t==='takeStart'?{...m,snap:structuredClone(m.snap)}:m);e.out=out;return e};
const run=(e,n,into)=>{const L=new Float32Array(n),R=new Float32Array(n);for(let i=0;i<n;i+=128){e.cf=0;e.process(L.subarray(i,i+128),R.subarray(i,i+128),Math.min(128,n-i))}if(into)for(const v of L)into.push(v)};
/* play live, take about two seconds, then render the take the way Save take does, and compare */
function take(msgs,setup,before){const live=mk();live.cf=0;live.msg({t:'all',S:{bpm:120,seed:1,patterns:clone(pats),chain:[]},P:{}});setup&&setup(live);
  live.msg({t:'play',pat:0,at:.01,spf:sr*60/120/4,q:[]});before&&before(live);live.msg({t:'take',on:true});
  while(live.take.st<2||live.take.pend)run(live,128);
  const ts=live.out.find(m=>m.t==='takeStart'),start=ts.snap.frame,pre=live.frame-start,L=[];
  run(live,48000,L);msgs&&msgs(live);run(live,48000,L);live.msg({t:'take',on:false});while(live.take.st!==0)run(live,128,L);
  const te=live.out.find(m=>m.t==='takeEnd'),r=ENG.create(sr,{});r.emit=()=>{};r.restore(structuredClone(ts.snap));
  const RL=new Float32Array(te.len),RR=new Float32Array(te.len);let i=0,li=0;
  while(i<te.len){let m=Math.min(128,te.len-i);while(li<te.log.length&&te.log[li][0]<=i)r.msg(te.log[li++][1]);if(li<te.log.length)m=Math.min(m,Math.max(1,te.log[li][0]-i));r.process(RL.subarray(i,i+m),RR.subarray(i,i+m),m);i+=m}
  let d=0;for(let k=0;k<Math.min(te.len-pre,L.length);k++)d=Math.max(d,Math.abs(L[k]-RL[k+pre]));return d}
const same=(name,...a)=>{const d=take(...a);ok(d<1e-3,'take matches the live sound: '+name+' (max difference '+d.toFixed(3)+')')};
same('tempo change in the rack',e=>{e.msg({t:'bpm',v:150});e.msg({t:'rk',spf:sr*60/150/4,q:[]})});
same('tempo change already queued when the take starts',null,null,e=>e.msg({t:'rk',spf:sr*60/120/4,q:[{f:sr*3,spf:sr*60/150/4}]}));
same('pattern cue',e=>e.msg({t:'cue',i:1,at:(e.frame+12000)/sr}));
same('rack stop at a time',e=>e.msg({t:'stop',at:(e.frame+24000)/sr}));
same('notes from a wire',e=>{e.msg({t:'nin',k:'on',n:60,v:100,at:e.frame/sr+.01});e.msg({t:'nin',k:'off',n:60,at:e.frame/sr+.5})});
same('wired note held when the take starts',e=>e.msg({t:'nin',k:'off',n:60,at:e.frame/sr+.1}),e=>{for(const s of e.S.patterns[0].g)s.g='r'},e=>{e.msg({t:'nin',k:'on',n:60,v:100,at:0});run(e,4800)});
same('rack swing',null,e=>e.msg({t:'rsw',v:.4}));
same('rack key',null,e=>e.msg({t:'km',tab:Array.from({length:128},(_,i)=>i+5)}));
for(const [k,want] of[['half','1 1 2 2'],['rep','1 2 3 4 1 2']]){const e=mk();let info=[];e.cf=0;e.msg({t:'all',S:{bpm:120,seed:1,patterns:clone(pats),chain:[]},P:{}});
  const go=s=>{const L=new Float32Array(128),R=new Float32Array(128);for(let i=0;i<s*sr;i+=128){e.process(L,R,128);const q=e.q;if(q.info&&info.at(-1)?.tot!==q.info.tot)info.push(q.info)}};
  e.msg({t:'play',pat:0});go(3.1);e.msg({t:'perf',k,on:true,n:4});go(1);e.msg({t:'stop'});go(.5);info=[];e.q.info=null;e.msg({t:'play',pat:0});go(1.2);
  const got=info.map(x=>x.gi+1).join(' ');ok(got.startsWith(want),'latched '+k+' starts at step 1 after Stop, Play: '+got)}
const r=await rack(NEW); await r.add('akoben'); const f=r.fr('akoben');
const key=(type,code)=>f.evaluate(([type,code])=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true})),[type,code]);
await key('keydown','KeyA'); await sleep(200); await key('keydown','Period'); await key('keyup','Period'); await key('keyup','KeyA'); await sleep(300);
const held=await f.evaluate(()=>[...U.keysDown]); ok(!held.length,'no key left held after an octave change, held='+held);
for(const id of['ch','mi','swing']){const c=await f.evaluate(id=>{U.sel=0;edit(p=>{p.g[0].g='n';p.g[1].g='r'});renderToolbar();edit(p=>{p.g[1].g='n'});
    const get=()=>id==='swing'?P().swing:P().g[0][id],was=get(),i=document.querySelector('#c_'+id);
    for(const v of[id==='ch'?60:id==='mi'?5:60,id==='ch'?40:id==='mi'?9:66]){i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}i.dispatchEvent(new Event('change',{bubbles:true}));undo();
    return{g1:P().g[1].g,back:get()===was}},id);
  ok(c.g1==='n'&&c.back,'Undo after a '+id+' drag takes back that drag only: step 2 gate='+c.g1+' value restored='+c.back)}
const lk=await f.evaluate(()=>{U.sel=0;renderStep();edit(p=>{p.mo={};p.g[1].g='n'});const i=document.querySelector('#lk_cut');i.value=10;i.dispatchEvent(new Event('input',{bubbles:true}));undo();return{g1:P().g[1].g,lock:P().mo.cut?P().mo.cut[0]:null}});
ok(lk.g1==='n'&&lk.lock==null,'a lock set with the arrow keys has its own undo step');
const e=await f.evaluate(()=>{S.dice.evolve=1;U.playing=true;U.undo=[];const snap=()=>JSON.stringify(P()),before=snap();
  for(let n=1;n<6&&snap()===before;n++)onEng({t:'loop',i:S.cur,cyc:n});
  const changed=snap()!==before;undo();U.playing=false;return{changed,back:snap()===before}});
ok(e.changed&&e.back,'Undo walks an Evolve change back: changed='+e.changed+' restored='+e.back);
const mo=await f.evaluate(()=>{U.motArm=true;U.playing=true;U.undo=[];document.querySelector('#f_cut').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));const n=U.undo.length;window.dispatchEvent(new PointerEvent('pointerup'));U.motArm=false;U.playing=false;return n});
ok(mo===1,'a motion-recording move has its own undo step');
ok(await f.evaluate(()=>{const e=ENG.create(48000);e.emit=()=>{};e.take={st:2,startF:0,log:[]};const p={x:1};e.msg({t:'pat',i:0,p});p.x=2;return e.take.log[0][1].p.x===1}),'a take keeps the pattern as it was sent, not as later motion changed it');
await closeAll();
