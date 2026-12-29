// DWE-09: takes hear the lanes, Undo brings the effects back, exports keep the rack tempo, a held Repeat stays held, Speed changes stay on the grid.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');const f=r.fr('dwennimmen');
const fx=()=>f.evaluate(()=>JSON.stringify([S.fx.duck,S.fx.revSize,S.fx.glue,S.fx.dlyFb,S.kit[0].rev]));
const click=id=>f.evaluate(id=>document.querySelector(id).click(),id);
const a=await fx();
await f.evaluate(()=>[...document.querySelectorAll('#mix button')].find(b=>b.textContent==='Rumble').click());const rum=await fx();
await click('#bUndo');ok(await fx()===a,'Undo after a Kit preset brings the effects back: '+a+' / '+await fx());
await click('#bRedo');ok(await fx()===rum,'Redo gives the preset again');
await click('#bReset');await click('#bReset');await click('#bUndo');ok(await fx()===rum,'Undo after Reset all brings the effects back: '+await fx());
const perf=await f.evaluate(()=>{pushUndo();P().tracks[1].steps[2]=mkStep(100);S.fx.ghosts=40;undo();const g=S.fx.ghosts;S.fx.ghosts=0;return g});
ok(perf===40,'undoing a step leaves the Perform faders alone');
await f.evaluate(()=>ensureAudio());
await r.ev(()=>{const i=document.querySelector('#bpm')||document.querySelector('#bpmIn');i.value='128.3';i.dispatchEvent(new Event('change',{bubbles:true}))});await sleep(800);
const bpm=await r.ev(()=>RACK_HOST.bpm);ok(await f.evaluate(()=>S.bpm)===bpm,'export tempo = rack tempo at 128.3');
await f.evaluate(()=>{pushUndo();P().tracks[1].steps[2]=mkStep(100)});await click('#bUndo');ok(await r.ev(()=>RACK_HOST.bpm)===bpm,'Undo never changes the rack tempo');
await f.evaluate(()=>{for(const i of [0,4,8,12])P().tracks[0].steps[i]=mkStep(100)});
await r.ev(()=>document.querySelector('#bPlay').click());await sleep(600);
// lanes holding BD decay, BD filter and the kick duck away from where the hand left them
await r.ev(()=>{const a=RACK_HOST._dbg().D.dwennimmen.adapter,now=Math.round(RACK_HOST.ctx.currentTime*RACK_HOST.ctx.sampleRate);
  for(const[k,v]of[['bd.dec',100],['bd.filt',80],['duck',70]])a.autoSend([[k,now,v,1],[k,now+100,v,0]])});
await f.evaluate(()=>{window.__h=[];const h=A.eng.hit.bind(A.eng);A.eng.hit=(...x)=>{if(x[0]===0)window.__h.push(x[3].decay);h(...x)};takeButton()});
await sleep(4500);await f.evaluate(()=>takeButton());await sleep(2500);
const t=await f.evaluate(()=>{const R=A.take.result||{evs:[],auto:[]},e=R.evs.filter(e=>e.ti===0);return{heard:[...new Set(window.__h)],dec:[...new Set(e.map(e=>e.p.decay))],duck:[...new Set(e.map(e=>e.fx&&e.fx.duck))]}});
ok(t.dec.length&&t.dec.every(v=>t.heard.includes(v)),'take stores the BD decay that was heard: '+t.heard+' / '+t.dec);
ok(t.duck.join()==='70','take stores the kick duck lane: '+t.duck);
// the offline render of the take follows the filter lane: much less high end than the same take without it
const en=await f.evaluate(async()=>{const R=A.take.result,go=async au=>{const b=await renderEvents({kit:R.kit,fx:Object.assign({},R.fx0),bpm:R.bpm},R.evs,R.dur,48000,{dry:true},au),d=b.getChannelData(0);let s=0;for(let i=0;i<d.length;i++)s+=d[i]**2;return s};
  return{lane:await go(R.auto),none:await go([])}});
ok(en.lane<en.none*.3,'the take render plays the filter lane (high-pass takes the kick away): '+en.lane.toExponential(2)+' vs '+en.none.toExponential(2));
await r.ev(()=>{const a=RACK_HOST._dbg().D.dwennimmen.adapter;a.autoSend([['bd.dec',null],['bd.filt',null],['duck',null]])});
// a Repeat latched mid-bar loops the same two steps across bar lines, and again after Stop and Play
const rep=async()=>{await sleep(5000);return f.evaluate(()=>({c0:A.clock.repeat&&A.clock.repeat.c0[0],seen:__p.slice(2,34)}))};
const same=x=>x.c0!=null&&x.seen.length>20&&x.seen.every(i=>i===x.c0%16||i===(x.c0+1)%16);
for(let i=0;i<400;i++){if(await f.evaluate(()=>A.playing&&A.clock.tr[0].count>=9&&A.clock.tr[0].count<=12))break;await sleep(20)}
await f.evaluate(()=>{U.rate=2;window.__p=[];const o=onEv;window.onEv=e=>{if(e.type==='pos'&&e.ti===0)__p.push(e.idx);o(e)};U.latch=true;setPerf('repeat',true)});
let x=await rep();ok(same(x),'held Repeat from step '+x.c0+' stays on its steps: '+x.seen.join(' '));
await r.ev(()=>document.querySelector('#bPlay').click());await sleep(500);await f.evaluate(()=>{__p=[]});await r.ev(()=>document.querySelector('#bPlay').click());
x=await rep();ok(same(x),'latched Repeat holds after Stop and Play: '+x.seen.join(' '));
await f.evaluate(()=>{setPerf('repeat',false);U.latch=false});
// Speed 1½ and back, on a free-running pattern: the track returns to the 16th grid
const off=await f.evaluate(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));P().reset='free';await w(300);let worst=0;
  for(const ms of[500,620,740]){P().tracks[0].speed=1.5;await w(ms);P().tracks[0].speed=1;await w(400);const d=(A.clock.tr[0].grid-A.clock.mGrid)/A.clock.sd(A.clock.mGrid);worst=Math.max(worst,Math.abs(d-Math.round(d)))}return worst});
ok(off<.02,'a track is back on the grid after a Speed change: off by '+off.toFixed(3)+' steps');
await closeAll();
