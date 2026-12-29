import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
let slow=0;
const r=await rack(NEW,null,async c=>{await c.route('**/dev/dwennimmen.html*',async route=>{if(slow)await sleep(slow);await route.continue()})});
await sleep(500);
await r.add('dwennimmen');
await r.ev(()=>{const G=RACK_HOST._dbg();const A=G.ensureArr();A.scenes=[{id:'sc1',name:'WithDWE',col:0,pat:{dwennimmen:1}},{id:'sc2',name:'NoDWE',col:0,pat:{}}];A.secs=[{id:'A',name:'A',bars:2,sc:'sc1',fo:null}];A.on=false;G.st.arr.view='scenes'});
await sleep(1500);
for(const sc of ['sc2','sc1']){
  slow=5000; await r.p.reload({waitUntil:'commit'}); await sleep(1800);
  const s=await r.ev(async sc=>{const G=RACK_HOST._dbg();const d=G.D.dwennimmen;const before={loaded:d.loaded,adapter:!!d.adapter,arm:d.c.arm};return before},sc);
  await r.ev(()=>{if(RACK_HOST._dbg().st.open!=='@arr')document.querySelector('#bArr').click();RACK_HOST._dbg().st.arr.view='scenes';document.body.focus()});
  await r.p.waitForFunction(()=>document.querySelectorAll('button.go').length===2,null,{timeout:2000});   // the Arranger draws on the next frame
  await r.ev(n=>[...document.querySelectorAll('button.go')].find(b=>b.textContent.includes(n)).click(),sc==='sc2'?'NoDWE':'WithDWE');await sleep(100);console.log('launched', await r.ev(()=>RACK_HOST.playing));
  console.log('at launch',s);
  await r.up(['dwennimmen']); await sleep(5000);
  const o=await r.ev(()=>{const G=RACK_HOST._dbg();const d=G.D.dwennimmen;return {play:RACK_HOST.playing,dwe:d.adapter.playing(),pat:d.adapter.patterns().cur,arm:d.c.arm}});
  console.log(sc,o);
  if(sc==='sc2')ok(!o.dwe,'scene without DWE: it stays silent');else ok(o.dwe&&o.pat===1,'scene with DWE pattern 2: plays pattern 2');
  await r.ev(()=>RACK_HOST._dbg().stop()); slow=0; await sleep(500);
}
await closeAll();
