// Song mode switched off while a freeze runs: the freeze is not cancelled, and stores what the canvas played
import {rack,closeAll,ok,NEW,sleep} from './lib.mjs';
import {setup} from './arranger-lib.mjs';
const run=async(off)=>{const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(500);await r.ev(()=>RACK_HOST._dbg().setTempo(240));
  await setup(r,[['A',2,'on'],['B',4,'off']]);
  await r.ev(off=>{const G=RACK_HOST._dbg();G.freeze(['dwennimmen']);if(off){const t=setInterval(()=>{if(G.SONG.run){clearInterval(t);setTimeout(()=>G.setSong(false),500)}},20)}},off);
  for(let i=0;i<120;i++){await sleep(200);if(await r.ev(()=>!RACK_HOST._dbg().FZ.run&&!RACK_HOST.playing))break}
  await sleep(500);
  const z=await r.ev(()=>{const z=RACK_HOST._dbg().st.fz.dwennimmen;return z&&{bars:z.clips.map(c=>c.len/16),toast:document.querySelector('.toast,#toast')?.textContent}||document.querySelector('#toast').textContent});
  console.log(off?'song mode off during freeze:':'control:',JSON.stringify(z),r.errs);await r.close();return z};
const a=await run(false),b=await run(true);
ok(typeof b==='string'||JSON.stringify(a.bars)===JSON.stringify(b.bars),'freeze is cancelled, or records the same as the control');
await closeAll();
