// HWD-01: a held key is let go when the sequence starts; dice history and Undo never write over another pattern; Transpose resets on screen
import fs from 'fs';
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const ROOT=NEW===8766?'/tmp/base':new URL('../..',import.meta.url).pathname;
const s=fs.readFileSync(ROOT+'/dev/hwemudua.html','utf8');
const ENG=new Function(s.slice(s.indexOf('function HWD_ENGINE(){'),s.indexOf('</script>',s.indexOf('function HWD_ENGINE(){')))+';return HWD_ENGINE()')();
const sr=48000,L=new Float32Array(128),R=new Float32Array(128);
for(const t of['key','nin']){const E=ENG.create(sr);E.emit=()=>{};
  const go=sec=>{let pk=0;for(let i=0;i<sec*sr;i+=128){E.process(L,R,128);for(const v of L)pk=Math.max(pk,Math.abs(v))}return pk};
  E.msg({t:'p',P:{...ENG.DEF,gate:'seq'}});
  E.msg({t:'sq',Q:{cur:0,root:33,ivs:[0,2,3,5,7,8,10],vel:.7,pats:[{len:16,rate:1,sw:0,gate:.5,dir:'fwd',st:[],pr:[]}]}});   // empty: only a stuck note can sound
  E.msg({t,k:'on',n:48,v:100});go(.3);E.msg({t:'play',p:0,bpm:120,at:0});go(.3);E.msg({t,k:'off',n:48});go(1);const a=go(1);E.msg({t:'stop'});go(1);const b=go(1);
  ok(a<.001&&b<.001,'a '+t+' note held into Play is let go: peak playing '+a.toFixed(3)+', stopped '+b.toFixed(3))}
{ // Stop before a start that still waits for its bar
  const E=ENG.create(sr);let n=0;E.emit=m=>{if(m.t==='sq'&&m.i>=0)n++};const go=sec=>{for(let i=0;i<sec*sr;i+=128)E.process(L,R,128)};
  E.msg({t:'p',P:{...ENG.DEF,gate:'seq'}});E.msg({t:'sq',Q:{cur:0,root:33,ivs:[0,2,3,5,7,8,10],vel:.7,pats:[{len:16,rate:1,sw:0,gate:.5,dir:'fwd',st:[],pr:[]}]}});
  go(.1);E.msg({t:'play',p:0,bpm:120,at:.5});E.msg({t:'stop'});go(2);ok(n===0,'Stop before a queued start leaves the sequencer stopped ('+n+' steps)')}
const r=await rack(NEW); await r.add('hwemudua'); const f=r.fr('hwemudua');
const notes=i=>f.evaluate(i=>JSON.stringify(S.sq.pats[i].st),i);
await f.evaluate(()=>document.querySelector('#bDie').click());
const p1=await notes(0); await f.evaluate(()=>pickPat(1)); const p2=await notes(1);
await f.evaluate(()=>document.querySelector('#dPrev').click());
ok(await notes(1)===p2&&await notes(0)!==p1,'dice ◀ after switching pattern writes the pattern it rolled, not the one shown');
await f.evaluate(()=>document.querySelector('#tUndo').click()); ok(await notes(0)===p1,'and Undo takes that ◀ back');
await f.evaluate(()=>{pickPat(1);document.querySelector('#bDie').click();document.querySelector('#dPrev').click()});
ok(await notes(1)===p2&&await notes(0)===p1,'◀ after a roll on a second pattern gives back what that pattern had');
for(const how of['cue','start']){
  await f.evaluate(()=>{pickPat(0);sqUndoPush();pat().st[0].on^=1;sqChanged()});
  const before=await notes(1);
  await r.p.evaluate(how=>{const a=RACK_HOST._dbg().D.hwemudua.adapter;return how==='cue'?a.cue(1,0):a.start(RACK_HOST.ctx.currentTime+.1,0,1,0,0)},how); await sleep(300);
  await f.evaluate(()=>document.querySelector('#tUndo').click());
  ok(await f.evaluate(()=>S.sq.cur)===1&&await notes(1)===before,'Undo leaves a pattern the rack switched to ('+how+') alone')}
await r.p.evaluate(()=>RACK_HOST._dbg().D.hwemudua.adapter.stop()); await sleep(3000);
const tr=await f.evaluate(()=>{U.tr=3;renderSeq();document.querySelector('#bTr').click();return document.querySelector('#bTr').textContent});
ok(tr==='Transpose 0','the Transpose button shows the reset while the engine rests: '+tr);
await closeAll();
