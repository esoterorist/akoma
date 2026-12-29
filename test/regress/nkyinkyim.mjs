// NKY-32: history after a reload or an Arranger cue, export swing and key.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW),f=r.p;const open=async()=>{await f.goto('http://127.0.0.1:'+NEW+'/dev/nkyinkyim.html');await sleep(2000)};
await open();
const addAndReturn=()=>{const st=S.I.layers[0].st,i=st.findIndex(s=>!s);st[i]={d:3,v:1,p:1,n:1};layerChanged(0);const h=S.hpos;goHist(h-1);goHist(h);return !!S.I.layers[0].st[i]};
await f.evaluate(()=>{nudge()});await sleep(800);await open();   // 18
ok(await f.evaluate(addAndReturn),'a step added after a reload survives Back, Fwd');
const k=await rack(NEW);await k.add('nkyinkyim');await sleep(3000);const h=k.fr('nkyinkyim');
await h.evaluate(()=>{keep();nudge()});
await k.ev(()=>{const D=RACK_HOST._dbg().D.nkyinkyim;D.adapter.cue(0,null)});
ok(await h.evaluate(addAndReturn),'a step added to an Arranger-cued slot survives Back, Fwd');
await open();   // 19
const x=await f.evaluate(async()=>{const go=async()=>JSON.stringify((await renderOff({gains:mixGains(),dry:true,bars:1,tail:'cut',sr:44100,ev:true})).ev);
  const a=await go();A.rsw=.32;const b=await go();A.rsw=0;window.RKM={tab:Array.from({length:128},(_,i)=>Math.min(127,i+1))};const c=await go();delete window.RKM;return{swing:a!==b,key:a!==c}});
ok(x.swing,'export follows the rack swing');ok(x.key,'export follows the rack section key map');
await closeAll();
