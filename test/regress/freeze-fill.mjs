// Freeze skips a section's Fill when the machine is off in that section's own scene: the fill is gone once frozen.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(500);
await r.ev(()=>{const G=RACK_HOST._dbg();G.ensureCtx();const A=G.ensureArr();G.setTempo(200);
  A.scenes=[{id:'on',name:'on',col:0,pat:{dwennimmen:-2}},{id:'off',name:'off',col:1,pat:{}}];const mk=(id,bars,sc,x)=>Object.assign({id,name:id,bars,sc,fo:null,key:null},x);
  A.secs=[mk('A',1,'on'),mk('B',8,'off',{fl:{sc:'on',n:1}})];A.clips=[];A.sel=0;A.tail=0;A.loop='off';A.on=true});
await r.tap(['bus']);
const run=async()=>{await r.ev(()=>{window.__T.bus.length=0;return RACK_HOST._dbg().play()});const b={};
  for(let i=0;i<70;i++){await sleep(200);const [playing,o]=await r.ev(()=>{const sr=RACK_HOST.ctx.sampleRate,o={},T=window.__T.bus.splice(0);if(RACK_HOST.playing)for(const [f,pk] of T){const bar=Math.floor(RACK_HOST.map.posAt(f/sr)/16+0.03);if(pk>0.005&&bar>=0&&bar<9)o[bar]=(o[bar]||0)+1}return [RACK_HOST.playing,o]});
    for(const k in o)b[k]=(b[k]||0)+o[k];if(!playing)break}
  await r.ev(()=>RACK_HOST._dbg().stop());await sleep(800);return b};
const live=await run();
await r.ev(()=>RACK_HOST._dbg().freeze(['dwennimmen']));for(let i=0;i<80;i++){await sleep(250);if(await r.ev(()=>!RACK_HOST._dbg().FZ.run))break}
await sleep(500);
const z=await r.ev(()=>{const G=RACK_HOST._dbg(),z=G.st.fz.dwennimmen;return z&&z.clips.map(c=>[c.s,c.at/16,c.len/16])});
const froz=await run();
console.log('loud blocks per bar (bar 8 = the fill): live',JSON.stringify(live),'| frozen',JSON.stringify(froz),'| frozen clips [section, bar, bars]',JSON.stringify(z),r.errs);
ok(live[8]>20&&froz[8]>live[8]*0.5,'the fill bar still sounds after Freeze');
await closeAll();
