// The take encoder breaks while a take ends: the recorder goes back to idle, and a Master change held for the take goes through
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const r=await rack(NEW,null,async c=>{await c.addInitScript(()=>{const W=window.Worker;window.__W=[];window.Worker=class extends W{constructor(...a){super(...a);window.__W.push(this)}}})});
await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.st.recLen=0;G.connect('out','rec');G.recButton();G.play()});await sleep(4500);
const a=await r.ev(async()=>{const G=RACK_HOST._dbg();for(const w of window.__W)if(w.onmessage&&/onEnc/.test(String(w.onmessage.name)))window.__e=w,w.onmessage=null;G.M.insHeld=true;G.recButton();await new Promise(r=>setTimeout(r,3500));const st=G.rec.state;
  if(window.__e)window.__e.dispatchEvent(new ErrorEvent('error',{message:'boom',cancelable:true}));await new Promise(r=>setTimeout(r,300));return{found:!!window.__e,st,after:G.rec.state,held:G.M.insHeld}});
ok(a.found&&a.st==='ending'&&a.after==='idle'&&!a.held,'a broken encoder lets the recorder go '+JSON.stringify(a));
await closeAll();
