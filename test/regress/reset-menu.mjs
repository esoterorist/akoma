import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);
for (const [kind,key,btn] of [['sat','drv','sdrv-sat1'],['cmp','thr','cthr-cmp1'],['ade','fb','afb-ade1'],['dst','drv','xdrv-dst1']]) {
  const id=kind+'1';
  await r.ev(k=>{const H=RACK_HOST._dbg();H.ensureCtx();H.addNode(k)},kind); await sleep(300);
  // right-click the node header, press Reset
  await r.ev(id=>{const n=document.querySelector(`.node[data-id="${id}"] .nh`);n.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:300}));[...document.querySelectorAll('.menu button')].find(b=>/^Reset/.test(b.textContent)).click()},id);
  const res=await r.ev(([id,kind,key,btn])=>{const inp=document.getElementById(btn);const want=+inp.max*0.5+ +inp.min*0.5+ (+inp.step)*7;inp.value=want;const set=inp.value;inp.dispatchEvent(new Event('input',{bubbles:true}));return {typed:set,shown:inp.value,state:RACK_HOST._dbg().st[kind][id][key]}},[id,kind,key,btn]);
  ok(Math.abs(res.state-res.typed)<0.06, `${kind}: after Reset, fader set to ${res.typed} -> state ${res.state}, fader now ${res.shown}`);
}
// right-click Remove on a mod node and a note node
for (const [k,id] of [['lfo','mod1'],['nt:tr','nt1']]) {
  await r.ev(k=>RACK_HOST._dbg().addNode(k),k); await sleep(200);
  const items=await r.ev(id=>{document.querySelector(`.node[data-id="${id}"] .nh`).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:300}));return document.querySelector('.menu').textContent},id);
  ok(/Remove/.test(items), `${id} menu: ${items}`);
}
console.log(r.errs.slice(0,5));
await closeAll();
