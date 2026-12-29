// Mate Masie: empty tape after a cancelled take, arming while REC waits, cancelling a queued pattern, clamped restore, a take kept when the machine is removed at once
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW,{'mms01.rack.v1':{v:1,sounds:[{a:9,d:'x',eng:99,fx:-3,E:[[5,-1,null,'.5']]}],pats:[],G:{vol:40},T:{arm:9,len:0,lv:[50,0,0,0],wear:-2}}});
await r.add('matemasie'); const f=r.fr('matemasie');
const c=await f.evaluate(()=>{ const p=S.sounds[0]; return [p.a,p.d,p.eng,p.fx,p.E[0].join(),S.G.vol,S.T.arm,S.T.len,S.T.lv[0],S.T.wear].join(' '); });
ok(c==='1 0.45 7 0 1,0,0.45,0.5 1 3 1 1.2 0','a saved state comes back inside its ranges ('+c+')');
await f.evaluate(async()=>{ await ensureAudio(); S.T.arm=0; setLen(4); });
await r.ev(()=>RACK_HOST._dbg().play()); await sleep(800);
await f.evaluate(()=>recToggle()); await sleep(150); await f.evaluate(()=>recToggle()); await sleep(500);
await f.evaluate(()=>setLen(1)); await sleep(500);
ok(await f.evaluate(()=>TP.L16===16&&!TP.rec),'an empty tape takes a new length after a cancelled take');

const q=await f.evaluate(async()=>{ pickPat(1); pickPat(0); const q=U.queued; await new Promise(r=>setTimeout(r,2500)); return [q,S.cur].join(); });
ok(q==='-1,0','tapping the playing pattern cancels the queued one ('+q+')');

await f.evaluate(()=>{ setLen(4); recToggle(); }); await sleep(50);
await f.evaluate(()=>document.querySelectorAll('.btn.arm')[1]?.click());
let rec=0; for(let i=0;i<50&&!rec;i++){ await sleep(100); rec=await f.evaluate(()=>TP.rec===1); }
ok(rec,'arming another track while REC waits for the bar still records');
await f.evaluate(()=>recToggle()); for(let i=0;i<60&&await f.evaluate(()=>TP.rec);i++) await sleep(100);
await sleep(300);
await r.ev(()=>RACK_HOST._dbg().removeNode('matemasie')); await sleep(800);
const kept=await r.ev(()=>new Promise(res=>{const q=indexedDB.open('matemasie'); q.onupgradeneeded=()=>q.result.createObjectStore('tape'); q.onsuccess=()=>{const g=q.result.transaction('tape').objectStore('tape').get('mms01.rack.v1.tape'); g.onsuccess=()=>res(g.result?g.result.tracks.length:0);};}));
ok(kept>0,'a take is kept when the machine is removed right after it');
await closeAll();
