import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW); await r.add('hwemudua'); const f=r.fr('hwemudua'); await sleep(800);
const set=(id,v)=>f.evaluate(([id,v])=>{const i=document.querySelector(id+' input');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))},[id,v]);
const get=()=>f.evaluate(()=>{const p=S.sq.pats[S.sq.cur];return{gate:p.gate,sw:p.sw,first:p.st.slice(0,4).map(s=>s.n+(s.on?'':'-')).join()}});
await f.evaluate(()=>document.querySelector('#tL').click()); // a step edit, with its undo entry
const a=await get(); await set('#fGate',.95); await set('#fSw',.8); const b=await get();
await f.evaluate(()=>document.querySelector('#tUndo').click()); const c=await get();
console.log(JSON.stringify({afterShift:a,afterFaders:b,afterUndo:c}));
ok(c.gate===b.gate&&c.sw===a.sw,'Undo takes back the last fader move only');
await closeAll();
