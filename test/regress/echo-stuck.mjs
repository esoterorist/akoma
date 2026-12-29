// Stop (or unwiring) while a Note Delay echo is still to come leaves the echo's note held in the destination synth.
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
async function run(mode){
  const r=await rack(NEW); await r.add('akoben','ananse');
  await r.ev(()=>{const G=RACK_HOST._dbg();G.addNode('nt:dl');G.st.nt.nt1.dq=8;G.st.nt.nt1.dn=1;G.connect('akoben','nt1','note');G.connect('nt1','ananse','note');G.D.ananse.c.arm=false;G.D.akoben.c.arm=false;G.play()});
  await sleep(1500); await r.tap(['ananse']);
  // a note starts on akoben and is still held when the user acts; its echo is half a bar later
  await r.ev(()=>RACK_HOST.notesOut('akoben',{k:'on',n:60,v:110,t:RACK_HOST.ctx.currentTime+0.03}));
  await sleep(200);
  await r.ev(m=>{const G=RACK_HOST._dbg();if(m==='stop')G.stop();else if(m==='unwire')G.removeWire(G.st.wires.find(w=>w.a==='nt1'&&w.b==='ananse'));else RACK_HOST.notesOut('akoben',{k:'off',n:60,t:RACK_HOST.ctx.currentTime})},mode);
  await sleep(9000);
  const pk=await r.ev(()=>Math.max(...window.__T.ananse.slice(-300).map(x=>x[1])));
  console.log(mode,'peak of ananse ~9 s later:',pk.toFixed(4)); if(r.errs.length)console.log(r.errs); await r.close(); return pk;
}
ok(await run('off')<0.002,'control: a normal note-off silences the echo');
ok(await run('stop')<0.002,'Stop while the source note is held: ananse is silent');
ok(await run('unwire')<0.002,'unwiring Delay -> ananse while held: ananse is silent');
await closeAll();
