// HWN-MX: ribbon under a redraw, project/demo load and song rows while playing, Kit Lock, solo in exports, saved mutes
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs'
const r=await rack(NEW); await r.add('hyewonhye')
await r.ev(()=>{const G=RACK_HOST._dbg();G.D.hyewonhye.c.arm=true;G.openMachine('hyewonhye')}); await sleep(600)
const f=r.fr('hyewonhye')
// bends and arpeggio with a real mouse, the panel redrawn under the finger
await r.p.click('#bPlay'); await sleep(800)
const hold=async x=>{await f.locator('#ribbon').scrollIntoViewIfNeeded();const b=await f.locator('#ribbon').boundingBox();await r.p.mouse.move(b.x+b.width*x,b.y+b.height/2);await r.p.mouse.down();await sleep(250)}
const up=async()=>{await r.p.mouse.up();await sleep(250)}
await hold(.5); await f.evaluate(()=>renderRib()); await sleep(200)
ok(await f.evaluate(()=>ARP.active),'arpeggio goes on through a redraw while held')
await up(); ok(!await f.evaluate(()=>ARP.active),'arpeggio stops on release after a redraw')
await hold(.5); await f.evaluate(()=>openStepEdit(0)); await up()
ok(!await f.evaluate(()=>ARP.active),'arpeggio is off after the step editor took the ribbon away')
await f.evaluate(()=>{closeStepEdit();S.ribbon.mode='PITCH';renderRib()})
await hold(.9); await f.evaluate(()=>renderRib()); await up()
ok(await f.evaluate(()=>S.ribbon.bend)===0,'pitch bend springs back after a redraw')
await f.evaluate(()=>{S.ribbon.mode='ARP';renderRib()})
// restore demo / load while playing a pattern the new bank lacks
const l=await f.evaluate(async()=>{pat(5);seq.pi=5;S.pi=5;applyProject({patterns:[serPattern(pat(0))],pi:0});await new Promise(r=>setTimeout(r,800));return {playing:seq.pi,shown:S.pi,exists:!!S.patterns[seq.pi]}})
ok(l.exists&&l.playing===l.shown,'sequencer follows a loaded project '+JSON.stringify(l))
// song rows
const s=await f.evaluate(()=>{S.patterns[1]=clone(S.patterns[0]);S.patterns[2]=clone(S.patterns[0]);S.view='song';const del=k=>{renderDeck();document.querySelectorAll('.songrow')[k].querySelector('.subbar:last-child button:last-child').click()}
  const next=()=>{try{return seq.o.nextPattern(seq)}catch(e){return e.message}},o={}
  S.song=[{p:0,r:1},{p:1,r:1}];S.songMode=true;seq.songPos=1;seq.songRep=0;del(1);o.last=next()
  S.song=[{p:0,r:2},{p:1,r:1},{p:2,r:1}];seq.songPos=1;seq.songRep=0;del(0);o.above=[seq.songPos,next()]
  S.songMode=false;seq.songPos=0;seq.songRep=0;S.song=[{p:2,r:1},{p:1,r:1}];renderDeck();[...document.querySelectorAll('button')].find(b=>b.textContent==='SONG MODE').click();o.on=next();return o})
ok(s.last===0,'deleting the playing last row goes on with row 1: '+s.last)
ok(s.above[0]===0&&s.above[1]===2,'deleting a row above keeps the song on its row '+s.above)
ok(s.on===2,'song mode switched on mid-play starts from row 1: '+s.on)
await r.p.click('#bStop'); await sleep(400)
// kit lock: saved, restored, and what export renders
const k=await f.evaluate(async()=>{S.songMode=false;S.pi=0;S.kitLock=true;S.lockKit=clone(pat().sounds);editKit()[0].level=.111;save();const saved=localStorage.getItem(STORE)
  S.lockKit=null;S.kitLock=false;load();const back=S.kitLock&&S.lockKit&&S.lockKit[0].level
  put(pat(0),0,[0,4]);put(pat(0),1,[2,6]);if(!S.lockKit)S.lockKit=clone(pat().sounds);for(let i=0;i<14;i++)S.lockKit[i].level=0;const b=await renderPattern({pi:0,loops:1,sr:44100,solo:null,tail:false,bpm:128})
  const peak=bufPeak(b);S.kitLock=false;S.lockKit=null;save();load();return {back,peak,off:S.kitLock}})
ok(k.back===.111,'kit-locked edit comes back after a reload: '+k.back)
ok(k.peak<.001,'export renders the locked kit (all levels 0 -> silence), peak '+k.peak)
ok(k.off===false,'kit lock off is restored too')
// solo and mutes in exports and saves
const m=await f.evaluate(async()=>{S.solos[0]=true
  const d=[...midiFile(0,1,128)];const has=n=>d.some((x,i)=>x===0x99&&d[i+1]===n)
  const o={kick:has(36),snare:has(38)};const e=await renderPattern({pi:0,loops:1,sr:44100,solo:null,tail:false,bpm:128});const a=e.getChannelData(0)
  S.solos[0]=false;S.mutes.fill(true);S.solos[0]=true;const e2=await renderPattern({pi:0,loops:1,sr:44100,solo:null,tail:false,bpm:128});o.soloWins=bufPeak(e2)
  S.solos.fill(false);S.mutes.fill(false);S.mutes[1]=true;S.solos[2]=true;S.songMode=true;save();S.mutes.fill(false);S.solos.fill(false);S.songMode=false;load()
  o.saved=[S.mutes[1],S.solos[2],S.songMode];return o})
ok(m.kick&&!m.snare,'MIDI export holds only the soloed part')
ok(m.soloWins>.01,'WAV export plays a soloed part like the machine does, peak '+m.soloWins)
ok(m.saved.every(Boolean),'mutes, solos and Song Mode are saved '+m.saved)
// an old save without the new fields still loads
ok(await f.evaluate(()=>{const o=JSON.parse(localStorage.getItem(STORE));for(const x of ['kitLock','lockKit','mutes','solos','songMode'])delete o.set[x];try{applyProject(o);return true}catch(e){return false}}),'an old save still loads')
ok(await f.evaluate(()=>{if(!S.kitLock){S.kitLock=true;S.lockKit=clone(pat().sounds)}const k=Object.keys(S.lockKit[0]).find(k=>typeof S.lockKit[0][k]==='number'),v=S.lockKit[0][k];commit();S.lockKit[0][k]=v+1;undo();return S.lockKit[0][k]===v}),'Undo takes back a knob moved under Kit Lock')
await closeAll()
