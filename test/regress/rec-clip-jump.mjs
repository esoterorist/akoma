// Rec clip that runs past a section end where the song does NOT go on in order (Loop section / follow action):
// the clip is filed linearly, over sections that never played, and their own clips are cut away.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
import {wav} from './arranger-lib.mjs';
for(const mode of ['loop section','follow action']){
  const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(500);
  await r.ev(async([mode,wav])=>{const G=RACK_HOST._dbg();G.ensureCtx();const A=G.ensureArr();G.setTempo(160);
    A.scenes=[{id:'sc1',name:'One',col:0,pat:{dwennimmen:-2}}];const mk=(id,x)=>Object.assign({id,name:id,bars:2,sc:'sc1',fo:null,key:null},x);
    A.secs=[mk('A',mode==='follow action'?{fo:{to:'C',ch:100}}:{}),mk('B'),mk('C')];A.clips=[];A.sel=0;A.tail=0;A.loop=mode==='loop section'?'sec':'off';A.clen=0;
    G.setSong(true);
    // B already has a take of its own on the same track
    G.addNode('audio1');await new Promise(f=>setTimeout(f,500));
    await G.clipImport('audio1',eval('('+wav+')')(3),2,32);
    A.clips[0].m='dwennimmen';   // (a 2-bar clip on the machine's tape, over section B)
    G.armToggle(G.D.dwennimmen);await G.clipRecButton();await G.play()},[mode,wav]);
  const before=await r.ev(()=>JSON.stringify(RACK_HOST._dbg().st.arr.clips.map(c=>[c.s,c.at/16,c.len/16])));
  const played=new Set();for(let i=0;i<22;i++){await sleep(330);played.add(await r.ev(()=>RACK_HOST._dbg().SONG.id))}
  await r.ev(()=>RACK_HOST._dbg().stop());await sleep(1200);
  const after=await r.ev(()=>RACK_HOST._dbg().st.arr.clips.map(c=>[c.s,c.at/16,c.len/16]));
  console.log(mode,'sections played',[...played].join(''),'| clips before',before,'| after [section, bar, bars]',JSON.stringify(after));
  ok(played.has('B')||after.some(c=>c[0]==='B'&&c[2]===2),mode+': section B never played, so its clip is left alone');
  await r.close();
}
await closeAll();
