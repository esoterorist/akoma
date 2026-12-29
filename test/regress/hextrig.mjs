// HEX-6: Control all, undo and import, paging, step-record audition, Duplicate, bounce swing, MIDI pitch, punch reverb.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW),f=r.p;
const open=async()=>{await f.goto('http://127.0.0.1:'+NEW+'/dev/hextrig/index.html');await f.evaluate(()=>localStorage.clear());await f.reload();await sleep(1200)};

await open();   // 1: Control all ends when another pattern is shown, or another project is loaded
await f.click('#btnAll');await f.click('.slot[data-n="1"]');await f.click('.tile[data-i="0"] [data-act="open"]');await f.click('#pop [data-tab="SYN"]');
const snap=()=>f.evaluate(()=>[HX.state.project.patterns[0].tracks[0].params.decay,HX.state.project.patterns[1].tracks[0].params.decay,!!HX.perform.all]);
const a=await snap();await f.focus('#pop .sl-track[aria-label="DECAY"]');await f.press('#pop .sl-track[aria-label="DECAY"]','End');const b=await snap();
ok(b[0]===a[0]&&b[1]!==a[1]&&!b[2],'Control all ends at a pattern change: the slider writes the pattern on screen ('+a+' -> '+b+')');
ok(await f.evaluate(()=>{HX.perform.allOn();HX.state.importJSON(HX.state.exportJSON());return !HX.perform.all}),'Control all ends when a project is loaded');

await open();   // 3, 4: loaded and undone settings reach the audio; other JSON is refused
await f.evaluate(()=>{HX.audio.ensure();const o=HX.audio.applyFx;window.__n=0;HX.audio.applyFx=(...x)=>{window.__n++;return o(...x)}});
await f.click('#btnIO');
await f.evaluate(()=>{const t=document.querySelector('#ioText'),p=JSON.parse(t.value);p.fx.volume=0;p.fx.dlyTime=7;t.value=JSON.stringify(p)});
await f.click('[data-io="load"]');await sleep(200);
ok(await f.evaluate(()=>window.__n>0),'loading a project sends its master FX to the audio');
ok(await f.evaluate(()=>{window.__n=0;HX.state.commit(true);HX.state.project.bpm=90;HX.state.undo();const u=window.__n;window.__n=0;HX.state.redo();return u>0&&window.__n>0}),'undo and redo send the FX (echo time follows the tempo)');
for(const bad of ['{"v":1,"nodes":[]}','{}','null','{"patterns":[]}']){
  const x=await f.evaluate(t=>{HX.state.project.patterns[0].name='MINE';document.querySelector('#ioText').value=t;document.querySelector('[data-io="load"]').click();return[HX.state.project.patterns[0].name,document.querySelector('#ioMsg').textContent]},bad);
  ok(x[0]==='MINE'&&/not a HEX-6/.test(x[1]),'"'+bad+'" is refused as not a project ('+x[0]+', "'+x[1]+'")')}
ok(await f.evaluate(()=>{const s=HX.state;s.commit(true);s.project.bpm=100;s.undo();return s.project.bpm!==100}),'standalone: undo still restores the tempo');

await open();   // 5: page arrows with an odd pattern length
await f.evaluate(()=>{HX.state.pat().len=20;HX.state.changed()});
const seen=[];for(let i=0;i<3;i++){await f.keyboard.press('ArrowRight');seen.push(await f.evaluate(()=>HX.ui.page))}
ok(seen.join()==='1,0,1','PAT LENGTH 20 has pages 1 and 2 only ('+seen+')');

await open();   // 6: trying a sound or a machine with step record armed writes nothing
await f.click('#btnRec');await f.click('.tile[data-i="0"] [data-act="open"]');await f.click('#pop [data-tab="SOUND"]');
const st=()=>f.evaluate(()=>JSON.stringify(HX.state.track(0).steps));
const s0=await st();await f.click('#pop .lib-item >> nth=1');ok(await st()===s0,'picking a sound leaves the steps alone');
await f.click('#pop [data-tab="TRK"]');await f.click('#pop button[data-machine="snare"]');ok(await st()===s0,'picking a machine leaves the steps alone');
ok(await f.evaluate(()=>{HX.seq.pad(0);return !!HX.state.track(0).steps[HX.ui.cursor]}),'a pad still records');

await open();   // 7: Duplicate with no empty slot does nothing
await f.evaluate(()=>{HX.state.project.patterns.forEach((p,i)=>{p.name='P'+(i+1);p.tracks[0].steps[0]=HX.state.mkStep()});HX.state.changed()});
await f.click('#btnDup');
const n=await f.evaluate(()=>HX.state.project.patterns.map(p=>p.name).join()+' @'+HX.state.project.current);
ok(n==='P1,P2,P3,P4,P5,P6,P7,P8 @0','Duplicate with 8 full patterns overwrites nothing ('+n+')');

await open();   // 9: exported notes are the ones MIDI out sends
const m=await f.evaluate(()=>{const T=HX.state.track(4);T.midiCh=1;const s=HX.state.mkStep(),out=[];HX.midi.note=(c,x)=>out.push(x);HX.seq.pad(4,0.8,0,true);
  return{wire:HX.exporter.notesFor(T,s,HX.sound.resolve(4,T,s,0,0.12,null))[0],pad:out[0],want:T.midiNote+T.params.pitch,pitch:T.params.pitch}});
ok(m.pitch!==0&&m.wire===m.want&&m.pad===m.want,'TONE with MIDI CH: export and pad send the note with its PITCH ('+m.wire+', '+m.pad+', want '+m.want+')');

await open();   // 10: a quick punch does not leave the reverb rebuilt with the punched scene
const made=await f.evaluate(async()=>{HX.audio.ensure();const w=t=>new Promise(res=>setTimeout(res,t));let count=0;
  const d=Object.getOwnPropertyDescriptor(ConvolverNode.prototype,'buffer');Object.defineProperty(ConvolverNode.prototype,'buffer',{configurable:true,get:d.get,set(v){count++;d.set.call(this,v)}});
  HX.state.project.perform.b=HX.state.project.perform.scenes.findIndex(s=>s.name==='UNDERWATER');await w(500);count=0;
  HX.perform.setPunch('b');await w(60);HX.perform.setPunch(null);await w(600);const quick=count;
  HX.perform.setPunch('b');await w(600);return{quick,held:count-quick}});
ok(made.quick===0&&made.held===1,'a 60 ms punch rebuilds nothing, a held one rebuilds once ('+made.quick+', '+made.held+')');

// in the rack
const k=await rack(NEW);await k.add('hextrig');await sleep(5000);const h=k.fr('hextrig');
await k.ev(()=>{RACK_HOST._dbg().st.swg=66});   // 8
const x=await h.evaluate(()=>{const P=JSON.parse(JSON.stringify(HX.state.project));P.swing=50;P.song.on=0;P.patterns[0].tracks[2].steps[1]=HX.state.mkStep();
  const at=evs=>evs.find(e=>e.kind==='note'&&e.track===2&&e.grid===1).pos,live=HX.core.create(()=>P,()=>RACK.swing());live.reset(0,0,0);
  return{live:at(live.advanceTo(4)),bounce:at(HX.exporter.events(P,0,16,0))}});
ok(x.live>1&&x.live===x.bounce,'bounce swings with the rack ('+x.bounce+', playback '+x.live+')');
// 2: undo and redo never move the rack's tempo
await h.evaluate(()=>{HX.state.commit(true);HX.state.track(0).steps[0]=HX.state.mkStep();HX.state.changed()});await sleep(400);
const bpm=()=>k.ev(()=>RACK_HOST.bpm);
await k.ev(()=>RACK_HOST.localTempo('x',140));await sleep(600);const t1=await bpm();
await h.evaluate(()=>document.querySelector('#btnUndo').click());await sleep(600);const t2=await bpm();
await k.ev(()=>RACK_HOST.localTempo('x',132));await sleep(600);
await h.evaluate(()=>document.querySelector('#btnRedo').click());await sleep(600);const t3=await bpm();
ok(t1===140&&t2===140&&t3===132&&await h.evaluate(()=>!!HX.state.track(0).steps[0]),'undo / redo of a step leave the rack tempo alone ('+[t1,t2,t3]+')');
await closeAll();
