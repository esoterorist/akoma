// NKN-08: Undo after "loop to track" leaves the loop on the track (the old sample and track settings are gone)
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('nkonsonkonson');await sleep(1500);
const u=await r.fr('nkonsonkonson').evaluate(async()=>{ensureCtx();S.sel=0;const t=S.tracks[0],get=()=>({file:t.file,len:t.buf&&t.buf.length,slices:t.p.slices});const before=get();
  const sr=S.ctx.sampleRate;setLaneBuf(0,S.ctx.createBuffer(2,sr*2,sr),1,0);laneToTrack(0);document.querySelector('#b-undo').click();return{before,after:get()}});
console.log(u);ok(JSON.stringify(u.before)===JSON.stringify(u.after),'Undo gives track 1 its sample back');
await closeAll();
