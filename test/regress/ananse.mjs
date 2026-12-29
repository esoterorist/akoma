// ANA-12: saving after load / clear, Take from the rack, Undo for Evolve and step faders, the two Holds, a tempo typed late.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await sleep(8000);await r.add('ananse');await r.add('fawohodie');const f=r.fr('ananse');await sleep(4600);
// a tempo typed on a machine added some time into the session reaches the rack
await f.evaluate(()=>{const i=document.querySelector('#bpm');i.value=140;i.dispatchEvent(new Event('change'))});await sleep(800);
ok(await r.ev(()=>RACK_HOST.bpm)===140&&await f.evaluate(()=>S.bpm)===140,'a BPM typed on a machine added late sets the rack tempo');
// back to the default tempo, so Clear all changes no tempo and only its own save can put it in storage
await r.ev(v=>RACK_HOST.localTempo('ananse',v),await f.evaluate(()=>defaultState().bpm));await sleep(800);
const stored=()=>f.evaluate(()=>JSON.parse(localStorage.getItem(LS)||'{}'));
await f.evaluate(()=>{const s=clone(S);s.names[0]='FROMFILE';const dt=new DataTransfer();dt.items.add(new File([JSON.stringify({state:s})],'p.json'));const i=document.querySelector('#fLoad');i.files=dt.files;i.dispatchEvent(new Event('change'))});
await sleep(900);
ok(((await stored()).names||[])[0]==='FROMFILE','a loaded project is saved');
await f.evaluate(()=>{edit(p=>{p.c[0]=[50,53,57]})});await sleep(700);
await f.evaluate(()=>{const b=document.querySelector('#bReset');b.click();b.click()});await sleep(900);
ok(!(await stored()).patterns[0].c[0].length,'Clear all is saved');
await f.evaluate(()=>storeScene('A'));await sleep(700);
await f.evaluate(()=>[...document.querySelectorAll('#perf button')].find(b=>b.textContent==='Clear').click());await sleep(800);
ok(!(await stored()).sc.A,'cleared scenes are saved');
// Undo
await f.evaluate(()=>{U.undo=[];S.dice.evolve=1;S.patterns[0].c[0]=[48,55,58,63];S.patterns[0].g[0].g='n';S.dice.lead=true;sendPat();renderAll();U.playing=true;
  const R=Math.random;Math.random=()=>0.01;onEng({t:'loop',i:0,cyc:1});Math.random=R;U.playing=false;S.dice.evolve=0});
ok(await f.evaluate(()=>P().c[0].join()!=='48,55,58,63'),'evolve changed the chord');
await f.evaluate(()=>undo());
ok(await f.evaluate(()=>P().c[0].join()==='48,55,58,63'),'Undo walks an Evolve change back');
const move=(id,v)=>f.evaluate(([id,v])=>{const i=document.querySelector(id);i.value=v;i.dispatchEvent(new Event('input'));i.dispatchEvent(new Event('change'))},[id,v]);
await f.evaluate(()=>{U.undo=[];U.redo=[];edit(p=>{p.c[4]=[60,64,67]});U.sel=0;U.tab='step';renderStep()});
await move('#c_ch',40);await sleep(200);await f.evaluate(()=>undo());
ok(await f.evaluate(()=>P().g[0].ch===100&&P().c[4].join()==='60,64,67'),'Undo takes back a step fader only, not the edit before it');
const sw=await f.evaluate(()=>P().swing);await move('#c_swing',66);await f.evaluate(()=>undo());
ok(await f.evaluate(()=>P().swing)===sw,'Undo takes back a Swing move');
const n=await f.evaluate(()=>{U.undo=[];const i=document.querySelector('#lk_cut');i.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));i.value=70;i.dispatchEvent(new Event('input'));return U.undo.length});
ok(n===1,'a lock fader moved with the keyboard can be undone');
// the Hold button stays on when the Hold pad is let go
const h=await f.evaluate(()=>{const E=ENG.create(48000);E.cf=0;E.msg({t:'sus',on:true});E.msg({t:'perf',k:'hold',on:true});E.msg({t:'perf',k:'hold',on:false});const a=E.q.sus;
  E.msg({t:'perf',k:'hold',on:true});E.msg({t:'sus',on:false});const b=E.q.sus;E.msg({t:'perf',k:'hold',on:false});return[a,b,E.q.sus]});
ok(h.join()==='true,true,false','sustain lasts while the Hold button or the Hold pad has it ('+h+')');
// Take from a stopped rack records bar 1
const st=()=>f.evaluate(()=>({st:U.takeSt,playing:U.playing}));
const stopRack=async()=>{await r.ev(()=>{document.querySelector('#bStop').click()});await sleep(3500)};
await f.evaluate(()=>ensureAudio());
await f.evaluate(()=>document.querySelector('#bTake').click());await sleep(900);
let a=await st();ok(a.st===2,'Take from a stopped rack records from bar 1 (state '+a.st+')');
await f.evaluate(()=>document.querySelector('#bTake').click());await stopRack();
// Take while the rack plays without ANA-12 waits for its bar
await r.ev(()=>{const H=RACK_HOST._dbg();H.D.ananse.c.arm=false;H.D.fawohodie.c.arm=true;document.querySelector('#bPlay').click()});await sleep(600);
ok(!(await st()).playing,'ANA-12 is stopped while the rack plays');
await f.evaluate(()=>document.querySelector('#bTake').click());await sleep(200);
a=await st();ok(!a.playing&&a.st===1,'Take waits for the join instead of starting off the grid');
await sleep(2600);a=await st();ok(a.st===2&&a.playing,'the take starts when the machine comes in (state '+a.st+')');
await f.evaluate(()=>document.querySelector('#bTake').click());await stopRack();
// Play pressed, then Take before the bar: the join is kept
await r.ev(()=>{const H=RACK_HOST._dbg();H.D.ananse.c.arm=false;document.querySelector('#bPlay').click()});await sleep(300);
await f.evaluate(()=>{togglePlay();document.querySelector('#bTake').click()});await sleep(2800);
a=await st();ok(a.st===2,'Take right after Play keeps the waiting join (state '+a.st+')');
await f.evaluate(()=>document.querySelector('#bTake').click());await stopRack();
// the rack stops before the machine comes in: nothing is left armed
await r.ev(()=>{const H=RACK_HOST._dbg();H.D.ananse.c.arm=false;document.querySelector('#bPlay').click()});await sleep(300);
await f.evaluate(()=>document.querySelector('#bTake').click());await sleep(200);await stopRack();
a=await st();ok(a.st===0&&!a.playing,'a Stop before the join drops the waiting take');
await closeAll();
