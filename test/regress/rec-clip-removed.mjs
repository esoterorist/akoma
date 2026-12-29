// Removing the playing section during a Rec clip: the clip is still filed over the next section, which never played, and cuts its clip.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
import {wav} from './arranger-lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(400);
await r.ev(async wav=>{const G=RACK_HOST._dbg();G.ensureCtx();const A=G.ensureArr();G.setTempo(160);
  A.scenes=[{id:'sc1',name:'One',col:0,pat:{dwennimmen:-2}}];A.secs=['A','B','C','D'].map(id=>({id,name:id,bars:2,sc:'sc1',fo:null,key:null}));A.clips=[];A.sel=0;A.tail=0;A.loop='off';A.clen=0;
  G.setSong(true);G.addNode('audio1');await new Promise(f=>setTimeout(f,400));await G.clipImport('audio1',eval('('+wav+')')(3),2,32);Object.assign(A.clips[0],{m:'dwennimmen',s:'C',at:0});
  G.armToggle(G.D.dwennimmen);await G.clipRecButton();await G.play()},wav);
let done=false;for(let i=0;i<42;i++){await sleep(200);if(!done&&await r.ev(()=>RACK_HOST._dbg().SONG.id==='B')){done=true;await r.ev(()=>RACK_HOST._dbg().st.arr.secs.splice(1,1))}}   // Remove section B while it plays
await r.ev(()=>RACK_HOST._dbg().stop());await sleep(1200);
const c=await r.ev(()=>RACK_HOST._dbg().st.arr.clips.map(c=>[c.s,c.at/16,c.len/16]));console.log('clips [section, bar, bars]',JSON.stringify(c));
ok(c.some(x=>x[0]==='C'&&x[1]===0&&x[2]===2),'the clip on section C (not played while recording) is left whole');
await closeAll();
