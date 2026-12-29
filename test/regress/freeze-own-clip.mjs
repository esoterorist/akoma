// A clip moved onto its frozen machine's audio plays instead of it, not on top; tape recorded over tempo moves follows another tempo section by section
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
import {setup} from './arranger-lib.mjs';
const r=await rack(NEW);await r.add('dwennimmen');await r.fr('dwennimmen').evaluate(()=>{for(const i of [0,4,7])randomTrack(i)});await sleep(500);
await setup(r,[['A',2,'on'],['B',2,'on']],{lanes:[{k:'tempo'}]});
await r.ev(()=>{const G=RACK_HOST._dbg(),A=G.st.arr;A.secs[0].au={tempo:[[0,0.4]]};A.secs[1].au={tempo:[[0,0.8]]};G.freeze(['dwennimmen'])});
for(let i=0;i<100;i++){await sleep(200);if(await r.ev(()=>!RACK_HOST._dbg().FZ.run&&!RACK_HOST.playing))break}
await r.ev(()=>{const G=RACK_HOST._dbg(),A=G.st.arr;A.lanes=[];for(const s of A.secs)delete s.au;G.setTempo(160);G.play()});
const seen=[];for(let i=0;i<28;i++){await sleep(200);seen.push(await r.ev(()=>{const H=RACK_HOST,G=H._dbg(),e=[...G.CLP.on.values()][0];return e&&H.playing&&[H.map.posAt(H.ctx.currentTime),+e.srcs[0].src.playbackRate.value.toFixed(3)]}))}
const S=seen.filter(Boolean),a=S.filter(x=>x[0]>1&&x[0]<31),b=S.filter(x=>x[0]>33&&x[0]<63);
ok(a.length&&a.every(x=>Math.abs(x[1]-160/120)<0.01)&&b.length&&b.every(x=>Math.abs(x[1]-0.8)<0.01),'recorded at 120 then 200 BPM, played at 160: speeds 1.333 then 0.8 '+JSON.stringify([a[0],b[0]]));
await r.ev(()=>{const G=RACK_HOST._dbg();G.stop();const c=G.st.fz.dwennimmen.clips[0];G.st.arr.clips.push({id:'own',m:'dwennimmen',s:'A',at:16,len:16,off:0,a:c.a});G.play()});
let two=0,n=0;for(let i=0;i<20;i++){await sleep(200);const k=await r.ev(()=>{const H=RACK_HOST,p=H.map.posAt(H.ctx.currentTime);return H.playing&&p>17&&p<31?[...H._dbg().CLP.on.values()].filter(e=>!e.stopT||e.stopT>H.ctx.currentTime+.45).length:-1});if(k>=0){n++;if(k>1)two++}}
ok(n>2&&!two,'one tape at a time under the clip ('+n+' looks, '+two+' doubled)');
await closeAll();
