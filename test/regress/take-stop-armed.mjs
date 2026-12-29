import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
for(const M of ['mframadan','akoben','ananse']){
const r=await rack(NEW); await r.add(M); const f=r.fr(M); await sleep(1500);
const T=()=>f.evaluate(()=>({st:U.takeSt,pl:U.playing,lab:document.querySelector('#bTake').textContent.trim()}));
const tb=()=>f.evaluate(()=>document.querySelector('#bTake').click());
const pos=()=>r.ev(()=>RACK_HOST.map.posAt(RACK_HOST.ctx.currentTime));
await r.ev(()=>document.querySelector('#bPlay').click()); await sleep(1200);
for(;;){const p=(await pos())%16;if(p>2&&p<4)break;await sleep(50)}
await tb(); await sleep(200); const a=await T(); await r.ev(()=>document.querySelector('#bStop').click()); await sleep(2500); const b=await T();
await tb(); await sleep(800); const c=await T();
await r.ev(()=>document.querySelector('#bPlay').click()); await sleep(1200); await tb(); await sleep(2500); const d=await T();
console.log(M,JSON.stringify({armed:a,afterStop:b,pressAgain:c,replayPress:d}));
ok(b.st===0,M+': Take is no longer Armed after Stop');
ok(c.st!==1||d.st!==1,M+': pressing Take again gets it out of Armed');
await r.close();
}
await closeAll();
