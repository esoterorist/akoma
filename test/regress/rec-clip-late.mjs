import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(400);
await r.ev(async()=>{const G=RACK_HOST._dbg();G.ensureCtx();const A=G.ensureArr();G.setTempo(120);
  A.scenes=[{id:'sc1',name:'One',col:0,pat:{dwennimmen:-2}}];A.secs=[{id:'A',name:'A',bars:1,sc:'sc1',fo:null,key:null},{id:'B',name:'B',bars:1,sc:'sc1',fo:null,key:null}];A.clips=[];A.sel=0;A.tail=0;A.loop='sec';A.clen=0;
  G.setSong(true);G.armToggle(G.D.dwennimmen);await G.play()});
await sleep(1500);
// press Rec clip 0.3 s before the loop comes round
const info=await r.ev(async()=>{const G=RACK_HOST._dbg(),H=RACK_HOST;for(;;){const left=H.map.timeAt(G.SONG.p0+G.SONG.bars*16)-H.ctx.currentTime;if(left<0.35&&left>0.2)break;await new Promise(f=>setTimeout(f,10))}await G.clipRecButton();const R=G.CLP.rec;return R&&{st:R.state,s:R.s,at:R.at,p0:R.p0,pend:G.SONG.pend&&G.SONG.pend.p}});
console.log('armed',JSON.stringify(info));
await sleep(6500);
const mid=await r.ev(()=>{const R=RACK_HOST._dbg().CLP.rec;return R&&{st:R.state,endP:R.endP,p0:R.p0}});
await r.ev(()=>RACK_HOST._dbg().stop());await sleep(1200);
const c=await r.ev(()=>RACK_HOST._dbg().st.arr.clips.map(c=>[c.s,c.at/16,c.len/16]));
console.log('after 6 s',JSON.stringify(mid),'clips',JSON.stringify(c),r.errs);
ok(c.some(x=>x[0]==='A'),'a Rec clip pressed late in a 1-bar Loop section records on that section');
await closeAll();
