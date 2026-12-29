import {sleep} from './lib.mjs';
export async function pair(a,b){
  const click=(r,t)=>r.ev(t=>[...document.querySelectorAll('.lk button')].find(x=>x.textContent===t).click(),t);
  const open=r=>r.ev(()=>document.querySelector('#bLink').click());
  await open(a); await click(a,'Host a jam');
  const code=await a.p.waitForSelector('.lk textarea[readonly]').then(()=>a.ev(()=>document.querySelector('.lk textarea[readonly]').value));
  await open(b); await b.ev(c=>{document.querySelector('.lk textarea').value=c},code); await click(b,'Join');
  const reply=await b.p.waitForSelector('.lk textarea[readonly]').then(()=>b.ev(()=>document.querySelector('.lk textarea[readonly]').value));
  await a.ev(c=>{document.querySelector('.lk textarea:not([readonly])').value=c},reply); await click(a,'Connect');
  for(let i=0;i<60;i++){await sleep(250); if(await a.ev(()=>AKOMA_LINK.state.phase==='on') && await b.ev(()=>AKOMA_LINK.state.phase==='on'))return true}
  return false;
}
