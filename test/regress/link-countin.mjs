// Linked: a count-in before recording a live input is kept, and both racks start on the same later bar 1
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
import {pair} from './link-lib.mjs';
import {setup} from './arranger-lib.mjs';
const a=await rack(NEW),b=await rack(NEW);
await a.ev(()=>{const G=RACK_HOST._dbg();G.addNode('audio1');G.ensureCtx()});await b.ev(()=>RACK_HOST._dbg().ensureCtx());await a.up(['audio1']);await setup(a,[['A',4,'on']]);
ok(await pair(a,b),'paired');
const o=await a.ev(async()=>{const H=RACK_HOST,G=H._dbg();G.st.cin=1;G.st.arr.on||G.setSong(true);G.CLP.arm.add('audio1');await G.clipRecButton();const t=H.ctx.currentTime;G.play();await new Promise(r=>setTimeout(r,700));return {wait:H.map.timeAt(0)-t,bar:240/H.bpm,rec:G.CLP.rec&&G.CLP.rec.state}});
ok(o.wait>o.bar+0.5&&o.wait<o.bar+3,'bar 1 waits for a bar of clicks '+JSON.stringify(o));
await sleep(500);const w=[await a.ev(()=>performance.timeOrigin+performance.now()+(RACK_HOST.map.timeAt(0)-RACK_HOST.ctx.currentTime)*1000),await b.ev(()=>performance.timeOrigin+performance.now()+(RACK_HOST.map.timeAt(0)-RACK_HOST.ctx.currentTime)*1000)];
ok(Math.abs(w[0]-w[1])<80,'both racks share it ('+Math.round(w[0]-w[1])+' ms apart)');
await sleep(2500);ok(await a.ev(()=>RACK_HOST.playing&&RACK_HOST._dbg().CLP.rec&&RACK_HOST._dbg().CLP.rec.state==='rec'),'recording runs');
await closeAll();
