// Duplicate of a machine that plays through another is plugged into the same one
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('sesawosuban','akoben');
const o=await r.ev(async()=>{const G=RACK_HOST._dbg();const t=['mframadan','sesawosuban','hyewonhye','matemasie'].find(b=>G.st.nodes[b]&&(G.connect('akoben',b,'plug'),G.st.wires.some(w=>w.a==='akoben'&&w.k==='plug')));
  document.querySelector('.node[data-id="akoben"] .nh').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:300}));[...document.querySelectorAll('.menu button')].find(b=>/^Duplicate/.test(b.textContent)).click();
  await new Promise(r=>setTimeout(r,1500));return {t,w:G.st.wires.filter(w=>w.a==='akoben_2').map(w=>w.b+'/'+(w.k||''))}});
ok(o.t&&o.w.length===1&&o.w[0]===o.t+'/plug','the copy is plugged in like its original '+JSON.stringify(o));
await closeAll();
