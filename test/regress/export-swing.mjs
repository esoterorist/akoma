// ASA-08 Save WAV and DWE-09 Export must carry the rack swing that is heard live
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW,null,c=>c.addInitScript(()=>{window.__files=[];window.claude={use:async()=>({save:async o=>{window.__files.push(o)}})}}));
await r.add('asaseyeduru','dwennimmen');
await r.ev(()=>{const i=document.querySelector('#clk-swing')||[...document.querySelectorAll('input[type=range]')].find(x=>x.id==='clk-swing');if(i){i.value=66;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))}});
await sleep(500);
const sw=await r.fr('asaseyeduru').evaluate(()=>RACK.swing());
console.log('rack swing for the machine (0..0.5 of a 16th):',sw);
const late=async(id)=>{const f=r.fr(id);
  return f.evaluate(async id=>{
    const sr=48000; let x;
    if(id==='asaseyeduru'){await AYD.ensureAudio();const p=AYD.pat();p.tr.forEach(t=>{t.v.fill(0);t.x={}});p.tr[7].v[1]=2;AYD.sendPat();AYD.S().G.sw=50;
      AYD.U; document.querySelector('#bWav').click(); for(let i=0;i<200&&!window.parent.__files.length&&!window.__files?.length;i++)await new Promise(r=>setTimeout(r,50));
      const files=window.__files&&window.__files.length?window.__files:window.parent.__files; const d=files.pop().data; const u=new Uint8Array(d.arrayBuffer?await d.arrayBuffer():d.buffer||d);
      let i=44;while(i<u.length){const v=(u[i]|u[i+1]<<8|u[i+2]<<16)<<8>>8;if(Math.abs(v)>80000)break;i+=3}
      return ((i-44)/6/sr)/(60/AYD.S().bpm/4)-1;}
    await ensureAudio();for(const t of P().tracks)t.steps.fill(null);P().tracks[7].steps[1]=mkStep(100);P().swing=50;save();
    let got=null;const R=renderEvents;window.renderEvents=(S0,evs,...a)=>{if(!got&&evs.length)got=evs[0].t/(15/S0.bpm)-1;return R(S0,evs,...a)};
    U.exp.master=true;U.exp.stems=false;U.exp.midi=false;U.exp.kit=false;U.exp.proj=false;A.dl=A.dl||{save:async()=>{}};await doExport();return got;},id)};
for(const id of ['asaseyeduru','dwennimmen']){const d=await late(id);ok(sw>0&&Math.abs(d-sw)<0.05,id+': the export puts the second 16th '+(+d).toFixed(2)+' of a step late, live plays it '+(+sw).toFixed(2)+' late')}
await closeAll();
