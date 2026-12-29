// FRA-64: note-offs, held keys, tie and Stop locks, undo, long press, export swing and key.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW),f=r.p;
const open=async()=>{await f.goto('http://127.0.0.1:'+NEW+'/dev/mframadan.html');await f.evaluate(()=>localStorage.clear());await f.reload();await sleep(1500)};
await open();
// a bare engine playing pattern p
await f.evaluate(()=>{window.__eng=(p,c)=>{const e=ENG.create(48000,{});e.emit=()=>{};e.msg({t:'all',S:{bpm:120,seed:1,patterns:[p],chain:[]},P:{c:c||defClouds(),g:Object.assign({},G0)}});e.msg({t:'play',pat:0});
  const L=new Float32Array(64),R=new Float32Array(64);e.to=fr=>{while(e.frame<fr)e.process(L,R,64);return e};return e}});

// 11: swing, early micro and ratchets: an earlier note's off leaves the next note alone
const g=await f.evaluate(()=>{const run=(sw,set)=>{const p=blankPattern(16);p.swing=sw;for(let i=0;i<16;i++){p.s[0][i].g='n';set&&set(p.s[0][i],i)}const e=__eng(p),on=[0,0];
    while(e.frame<96000){e.to(e.frame+64);if(e.cl[0].gate)on[Math.floor((e.frame-64)/6000)&1]+=64}return on.map(x=>+(x/48000).toFixed(2))};
  return{straight:run(50),swung:run(66),micro:run(50,(s,i)=>{if(!(i&1))s.mi=8}),rat:run(66,s=>{s.rt=2})}});
ok(g.swung[0]>g.straight[0]*.9,'swing 66: on-beat notes keep their gate ('+g.swung[0]+' s, straight '+g.straight[0]+')');
ok(g.micro[0]+g.micro[1]>1.4,'late micro timing: the next note keeps its gate ('+(g.micro[0]+g.micro[1]).toFixed(2)+' s open in all)');
ok(g.rat[0]>.5,'swing with ratchets: on-beat notes still sound ('+g.rat[0]+' s)');

// 13: a lock on a tie step is heard, and keeps the pitch
const t=await f.evaluate(()=>{const p=blankPattern(16);p.s[0][0].g='n';p.s[0][0].n=7;for(let i=1;i<16;i++)p.s[0][i].g='t';p.s[0][8].lk={cut:10};const e=__eng(p).to(6000*8+3000);return[Math.round(e.v(e.cl[0],'cut')),e.cl[0].note]});
ok(t[0]===10&&t[1]===7,'tie step lock applies, pitch stays (cut '+t[0]+', note '+t[1]+')');

// 14: after Stop the panel's values are back, for a key and for Hold
const s=await f.evaluate(()=>['key','hold','silent'].map(how=>{const p=blankPattern(16);p.s[0][0].g='n';p.s[0][0].lk={cut:10};const e=__eng(p).to(3000);
  e.msg({t:'stop'});e.msg({t:'pc',c:0,k:'cut',v:90});if(how==='key')e.msg({t:'key',c:0,on:true,n:0});if(how==='hold')e.msg({t:'pc',c:0,k:'hold',v:true});e.to(how==='silent'?48000*8:e.frame+6400);return e.v(e.cl[0],'cut')}));
ok(s.every(v=>v===90),'stopped after a locked step: the cloud follows the fader again (key, Hold, silence: '+s+')');

// 12: a key releases the cloud it played, whatever cloud or octave is selected by then
await f.evaluate(()=>{ensureAudio()});await sleep(800);
await f.evaluate(()=>{const snd=A.send;window.__m=[];A.send=(m,tr)=>{if(m.t==='key')window.__m.push(m.c+':'+m.on);snd(m,tr)}});
const run=async mid=>{await f.evaluate(()=>{selectCloud(0);window.__m=[]});await f.keyboard.down('a');await f.keyboard.press(mid);await f.keyboard.up('a');return f.evaluate(()=>window.__m.join(' '))};
const a=await run('ArrowDown');ok(a==='0:true 0:false','cloud changed while a key is down: cloud 1 is released ('+a+')');
const b=await run('.');ok(b==='0:true 0:false','octave changed while a key is down: the note is released ('+b+')');
const mi=await f.evaluate(()=>{selectCloud(0);window.__m=[];onMidi({data:[0x94,60,100]});selectCloud(1);onMidi({data:[0x84,60,0]});return window.__m.join(' ')});
ok(mi==='0:true 0:false','MIDI channel 5: the release goes to the cloud the note opened ('+mi+')');

// 15: velocity, swing and motion each have their own Undo step
const u=await f.evaluate(()=>{const p=()=>S.patterns[S.cur];selectCloud(0);edit(q=>{q.s[0][0].g='n'});edit(q=>{q.s[0][4].g='n'});U.sel=4;U.tab='step';renderTabs();
  const set=(id,v)=>{const i=document.querySelector(id);i.value=v;i.dispatchEvent(new Event('input'))};
  set('#c_stv',30);undo();const vel=[p().s[0][4].g,p().s[0][4].v];
  const sw=p().swing;set('#c_swing',66);undo();const swing=[p().s[0][4].g,p().swing===sw];
  U.motArm=true;U.playing=true;document.querySelector('#f_cut').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  onEng({t:'patw',i:S.cur,c:0,ix:0,st:Object.assign(clone(p().s[0][0]),{lk:{cut:5}})});window.dispatchEvent(new PointerEvent('pointerup'));U.motArm=false;U.playing=false;undo();
  return{vel,swing,mot:[p().s[0][4].g,p().s[0][0].lk]}});
ok(u.vel[0]==='n'&&u.vel[1]===100,'one Undo takes back a velocity drag only ('+u.vel+')');
ok(u.swing[0]==='n'&&u.swing[1],'one Undo takes back a swing drag only ('+u.swing+')');
ok(u.mot[0]==='n'&&!u.mot[1],'one Undo takes back recorded motion only ('+JSON.stringify(u.mot)+')');

// 16: a long press picks a step and leaves it as it was
for(const kind of ['t','l']){const v=await f.evaluate(async kind=>{U.page=0;edit(q=>{q.s[0][2].g=kind});const n=U.undo.length,c=document.querySelectorAll('#grid .st')[2];
    c.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',button:0}));await new Promise(res=>setTimeout(res,600));c.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch'}));return[S.patterns[S.cur].s[0][2].g,U.undo.length-n]},kind);
  ok(v[0]===kind&&v[1]===0,'long-pressed '+kind+' step stays, no Undo entry ('+v+')')}

// 17: export follows the rack swing and the section's key map
const d=await f.evaluate(async()=>{const p=blankPattern(16);for(let i=0;i<4;i++)p.s[0][i].g='n';const J={S:{bpm:120,seed:1,patterns:[p],chain:[]},P:{c:defClouds(),g:Object.assign({},G0)},reels:[],sr:48000,frames:48000,pat:0,log:true,o:{}};
  const go=async()=>{const x=await renderJob(J);return x.ev.filter(e=>e.k==='on').map(e=>[+(e.p-x.base16).toFixed(2),e.n])};
  const dry=await go();A.rsw=.32;window.RKM={tab:Array.from({length:128},(_,i)=>Math.min(127,i+1))};const wet=await go();A.rsw=0;delete window.RKM;return{dry,wet}});
ok(d.wet[1][0]>d.dry[1][0]+.2,'export swings with the rack (step 2 at '+d.wet[1][0]+', dry '+d.dry[1][0]+')');
ok(d.wet[0][1]===d.dry[0][1]+1,'export follows the section key map (note '+d.wet[0][1]+', dry '+d.dry[0][1]+')');
// a negative Micro plays early, also on the first step of the next pattern; Stop on the line keeps it silent
{const e=await f.evaluate(()=>{const mk=()=>{const p=blankPattern(16);return p},a=mk(),b=mk();a.s[0][4].g='n';a.s[0][4].mi=-12;b.s[1][0].g='n';b.s[1][0].mi=-23;
  const run=(o)=>{const e=ENG.create(48000,{});const on=[];e.emit=()=>{};e.cf=0;const ap=e.apply.bind(e);e.apply=x=>{if(x.k==='on')on.push([x.c,Math.round(e.frame)]);ap(x)};
    e.msg({t:'all',S:{bpm:120,seed:1,patterns:[a,b],chain:o.song?[{pat:0,reps:1},{pat:1,reps:1}]:[]},P:{c:defClouds(),g:Object.assign({},G0)}});e.msg({t:'play',pat:0,song:!!o.song,at:.1});
    if(o.q)e.msg({t:'queue',i:1});if(o.cue)e.msg({t:'cue',i:1,at:.1+2});if(o.stop)e.msg({t:'stop',at:.1+2});
    const L=new Float32Array(128),R=new Float32Array(128);while(e.frame<4800+96000+3000)e.process(L,R,128);return on.map(([c,f])=>[c,+((f-4800)/6000).toFixed(2)])};
  return{song:run({song:1}),q:run({q:1}),cue:run({cue:1}),stop:run({q:1,stop:1})}});
for(const k of['song','q','cue'])ok(e[k].length===2&&Math.abs(e[k][0][1]-3.5)<.02&&Math.abs(e[k][1][1]-(16-23/24))<.02,'negative Micro plays early ('+k+': '+JSON.stringify(e[k])+')');
ok(e.stop.length===1,'no early note of a step after Stop ('+JSON.stringify(e.stop)+')')}
await closeAll();
