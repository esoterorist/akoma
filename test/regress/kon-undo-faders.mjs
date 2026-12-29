// NKN-08: Undo of a step toggle also throws away track Length and step locks set after it
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('nkonsonkonson');await sleep(1500);
const u=await r.fr('nkonsonkonson').evaluate(()=>{S.sel=0;pushUndo();setStepOn(0,3,!tpat(0).steps[3].on);/* a grid click */
  const move=(id,v)=>{const w=document.querySelector('#'+id+' input, input#'+id)||AFD[id];if(!w)return false;w.value=v;w.dispatchEvent(new Event('input',{bubbles:true}));w.dispatchEvent(new Event('change',{bubbles:true}));return true};
  selectStep(0,0);const got=[];const fader=(label)=>[...document.querySelectorAll('input[type=range]')].find(i=>(i.getAttribute('aria-label')||i.closest('label,div').textContent).startsWith(label)&&i.offsetParent);
  const vel=fader('Velocity');if(vel){vel.value=30;vel.dispatchEvent(new Event('input',{bubbles:true}));got.push('vel')}
  const on=tpat(0).steps[3].on,before=.8;document.querySelector('#b-undo').click();return{got,before,after:tpat(0).steps[0].vel,kept:tpat(0).steps[3].on===on}});
console.log(u);ok(u.got.length&&u.after===u.before&&u.kept,'Undo takes back the velocity move only, not the step toggle before it');
await closeAll();
