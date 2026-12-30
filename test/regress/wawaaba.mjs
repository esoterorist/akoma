// WAW-64: notes in and out, starting midway, rack key and swing, an automated knob, Duplicate, a session with a table of its own,
// a render against a live take, a missing table and a damaged saved state.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const db=x=>10*Math.log10(x+1e-12), near=(a,b,d)=>Math.abs(a-b)<=d;
const lvl=(r,id,ms=250)=>r.ev(async([id,ms])=>{const T=__T[id];const n=T.length;await new Promise(z=>setTimeout(z,ms));const a=T.slice(n);return a.reduce((s,x)=>s+x[2],0)/Math.max(1,a.length)},[id,ms]);
const pat=f=>f.evaluate(()=>{const p=blankPat(16);for(let i=0;i<16;i++)p.st[i]={n:[40+i],l:1,v:100,r:1};S.pats[0]=p;sendPat(0);S.S[S.snd]=fromFac(FAC.findIndex(x=>x[0]==='Tin Ministry'));cur().P.dly=cur().P.rev=0;renderSound();sendSnd();renderSeq()});

async function playing(){
  const r=await rack(NEW);await r.add('wawaaba');const f=r.fr('wawaaba');await sleep(700);
  ok(await f.evaluate(()=>S.pats.every(p=>p.st.every(s=>!s.n.length))),'a new one in the rack has blank patterns');
  await r.tap(['wawaaba'],'pwr');const note=(k,n)=>r.ev(([k,n])=>{RACK_HOST.wake('wawaaba');RACK_HOST._dbg().D.wawaaba.adapter.noteIn(k,n,100,RACK_HOST.ctx.currentTime+.02)},[k,n])   /* woken first, as the rack does before every note */;
  await r.ev(()=>RACK_HOST._dbg().D.wawaaba.adapter.prepare());
  await f.evaluate(()=>{const s=fromFac(FAC.findIndex(x=>x[0]==='Split Hull'));s.T=['basic','basic'];Object.assign(s.P,{md:0,ls:0,l2:0,po1:.6,er:.2,cu1:.8});s.M.fill(0);S.S[0]=s;S.snd=0;renderSound();sendSnd()});await sleep(200);
  // every table reaches the engine whole: it sounds at low, middle and high notes (short tables once lost their upper copies)
  const mute=await f.evaluate(()=>{const bad=[];for(const id of TB.IDS){const s={name:'',P:Object.assign({},P0,{es:1,fy1:0,um:1}),M:Array(NSRC*NDST).fill(0),T:[id,'basic'],E:EFL(),mac:['','','','']};for(const n of [36,60,84,100]){const m=loudness(s,n);if(!(m>.02&&m<1))bad.push(id+' '+n+' '+m.toFixed(4))}}LABS=null;return bad});ok(!mute.length,'all 24 tables sound at four pitches '+mute.join(', '));
  await note('on',52);await sleep(150);const on=db(await lvl(r,'wawaaba'));await note('off',52);await sleep(600);const off=db(await lvl(r,'wawaaba'));
  ok(on>-50&&off<-90,'a note in is heard, and ends when it is let go ('+on.toFixed(0)+' / '+off.toFixed(0)+' dB)');
  // the cutoff played by the rack, then let go
  await note('on',52);await sleep(200);const s0=await f.evaluate(()=>JSON.stringify(S)),a=db(await lvl(r,'wawaaba'));
  const au=v=>r.ev(v=>RACK_HOST._dbg().D.wawaaba.adapter.autoSend([v==null?['cu1',null]:['cu1',RACK_HOST.ctx.currentTime*RACK_HOST.ctx.sampleRate,v,0]]),v);
  await au(0);await sleep(200);const b=db(await lvl(r,'wawaaba'));await au(null);await sleep(200);const c=db(await lvl(r,'wawaaba'));await note('off',52);
  ok(a-b>12&&near(a,c,1.5),'an automated cutoff closes the filter and letting go opens it again ('+[a,b,c].map(x=>x.toFixed(1))+' dB)');
  const pos=async v=>{await r.ev(v=>RACK_HOST._dbg().D.wawaaba.adapter.autoSend([v==null?['po1',null]:['po1',RACK_HOST.ctx.currentTime*RACK_HOST.ctx.sampleRate,v,0]]),v);await sleep(150);return f.evaluate(()=>U.vu.p&&U.vu.p[0])};
  await note('on',52);await sleep(100);const k=await f.evaluate(()=>cur().P.po1),p1=await pos(.9),p2=await pos(null);await note('off',52);
  ok(near(p1,.9,.02)&&near(p2,k,.02),'Position 1 follows the rack and comes back to the knob ('+[p1,p2,k]+')');
  ok(await f.evaluate(()=>JSON.stringify(S))===s0,'automation leaves the saved state alone');
  // notes out, starting midway, key and swing
  await pat(f);await sleep(300);
  await r.ev(()=>{const H=RACK_HOST;window.__N=[];const o=H.notesOut;H.notesOut=(id,e)=>{if(id==='wawaaba')__N.push(e);return o&&o.call(H,id,e)};H._dbg().D.wawaaba.adapter.noteListen(true)});await sleep(200);
  const run=(since,ms=1300)=>r.ev(async([since,ms])=>{__N.length=0;const A=RACK_HOST._dbg().D.wawaaba.adapter,t=RACK_HOST.ctx.currentTime+.15;await A.start(t,since,0,since);await new Promise(z=>setTimeout(z,ms));A.stop();await new Promise(z=>setTimeout(z,150));return __N.filter(e=>e.k==='on').map(e=>[e.n,+(e.t-t).toFixed(4)])},[since,ms]);
  const spp=await r.ev(()=>60/RACK_HOST._dbg().st.bpm/4),q=await run(0);ok(q.length>5&&q.every(([n,t],i)=>n===40+i&&near(t,i*spp,.002)),'its steps go out as notes, on the grid ('+JSON.stringify(q.slice(0,3))+')');
  const m=await run(6);ok(m.length>3&&m[0][0]===46&&near(m[0][1],0,.002),'started midway it begins on step 7 ('+JSON.stringify(m.slice(0,2))+')');
  await r.ev(()=>RACK_HOST._dbg().D.wawaaba.adapter.swing(.3));const w=await run(0);await r.ev(()=>RACK_HOST._dbg().D.wawaaba.adapter.swing(0));ok(near(w[1][1],1.3*spp,.003)&&near(w[2][1],2*spp,.003),'rack swing delays every second step ('+JSON.stringify(w.slice(0,3))+')');
  await r.ev(()=>RACK_HOST._dbg().D.wawaaba.adapter.keyMap(Array.from({length:128},(_,n)=>Math.min(127,n+2)),RACK_HOST.ctx.currentTime));const y=await run(0,700);await r.ev(()=>RACK_HOST._dbg().D.wawaaba.adapter.keyMap(null,RACK_HOST.ctx.currentTime));
  ok(y.length>2&&y[0][0]===42,'the rack key moves its notes ('+JSON.stringify(y.slice(0,2))+')');
  await sleep(2500);ok(db(await lvl(r,'wawaaba'))<-100,'silent again after Stop');await r.close()}

async function own(){
  const r=await rack(NEW);await r.add('wawaaba');const f=r.fr('wawaaba');await sleep(700);
  // Duplicate: same sound, then a life of its own
  await f.evaluate(()=>{cur().P.po1=.77;cur().name='Mother';saveNow()});
  await r.ev(()=>{document.querySelector('.node[data-id="wawaaba"] .nh').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:300}));[...document.querySelectorAll('.menu button')].find(b=>/^Duplicate/.test(b.textContent)).click()});
  await r.up(['wawaaba_2']);await sleep(700);const g=r.fr('wawaaba_2');const two=await g.evaluate(()=>{const o=[cur().name,cur().P.po1];cur().P.po1=.1;saveNow();return o});
  ok(two[0]==='Mother'&&two[1]===.77&&await f.evaluate(()=>cur().P.po1)===.77&&await f.evaluate(()=>JSON.parse(localStorage.getItem(LS)).S[0].P.po1)===.77,'Duplicate brings the sound along and then keeps its own');
  // a table of its own: a WAV of four frames, 2,048 samples each
  const id=await f.evaluate(async()=>{const n=8192,b=new ArrayBuffer(44+n*2),v=new DataView(b),s=(o,t)=>{for(let i=0;i<4;i++)v.setUint8(o+i,t.charCodeAt(i))};s(0,'RIFF');v.setUint32(4,36+n*2,true);s(8,'WAVE');s(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,44100,true);v.setUint32(28,88200,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*2,true);
    for(let i=0;i<n;i++){const k=1+(i>>11),p=(i&2047)/2048;v.setInt16(44+i*2,12000*(Math.sin(2*Math.PI*p)+.5*Math.sin(2*Math.PI*p*(k+2))),true)}await readFile(0,new File([b],'Mine.wav'));for(let i=0;i<50&&cur().T[0][1]!==':';i++)await new Promise(z=>setTimeout(z,50));saveNow();return cur().T[0]});
  ok(/^u:/.test(id),'a WAV becomes a table ('+id+')');
  const bad=await f.evaluate(async()=>{await readFile(1,new File([new Uint8Array(300)],'x.wav'));return MSG[1].textContent});ok(/not a WAV/.test(bad),'a file that is no WAV is refused in words ('+bad+')');
  const s=await r.save();ok(s.idb['waw64-rack']&&s.idb['waw64-rack'].tabs.length===1&&s.ls['waw64.rack.v1'],'the session file carries the sound and its table');await r.close();
  const q=await rack(NEW);await q.open(s);await q.up(['wawaaba']);await sleep(900);const h=q.fr('wawaaba'),back=await h.evaluate(()=>[cur().T[0],UT.has(cur().T[0]),UT.size,$('#i1').textContent]);
  ok(back[0]===id&&back[1]&&/4 frames/.test(back[3]),'opened elsewhere, the table is there ('+back+')');
  await q.tap(['wawaaba'],'pwr');await q.ev(async()=>{const a=RACK_HOST._dbg().D.wawaaba.adapter;await a.prepare();RACK_HOST.wake('wawaaba');a.noteIn('on',50,110,RACK_HOST.ctx.currentTime+.02)});await sleep(300);ok(db(await lvl(q,'wawaaba'))>-55,'and it sounds');
  // without it
  await h.evaluate(async()=>{const s=clone(cur());s.T=['u:gone123','basic'];s.tn=['Lost one',null];S.S[S.snd]=s;renderSound();sendSnd()});await sleep(300);const m=await h.evaluate(()=>MSG[0].textContent);ok(/Lost one/.test(m)&&/Basic/.test(m),'a missing table is named and Basic plays ('+m+')');
  await q.ev(()=>{RACK_HOST.wake('wawaaba');RACK_HOST._dbg().D.wawaaba.adapter.noteIn('on',45,110,RACK_HOST.ctx.currentTime+.02)});await sleep(300);ok(db(await lvl(q,'wawaaba'))>-55,'and is heard');await q.close()}

// closed and silent, the rack rests it: a note down a wire has to wake it and be heard
async function resting(){
  const r=await rack(NEW);await r.add('denkyem','wawaaba');await sleep(500);await r.tap(['wawaaba'],'pwr');
  await r.ev(async()=>{const G=RACK_HOST._dbg();G.connect('denkyem','wawaaba','note');await G.D.wawaaba.adapter.prepare()});
  let z=false;for(let i=0;i<50&&!z;i++){await sleep(200);z=await r.ev(()=>RACK_HOST._dbg().D.wawaaba.asleep)}
  await sleep(1000);ok(z,'closed and silent, it rests');
  const go=k=>r.ev(k=>RACK_HOST.notesOut('denkyem',{k,n:48,v:110,t:RACK_HOST.ctx.currentTime+.02}),k);
  await go('on');await sleep(200);const on=db(await lvl(r,'wawaaba'));await go('off');
  ok(on>-50&&!await r.ev(()=>RACK_HOST._dbg().D.wawaaba.asleep),'a note from another machine wakes it and is heard ('+on.toFixed(0)+' dB)');await r.close()}

async function damaged(){
  const junk={v:1,S:[null,5,{P:{po1:1e9,uc:99,lvl:'x',cu1:-4,wt1:55,er:null},M:[1e9,'a'],T:[7,'nope'],E:[[9,9,9]],mac:3},{P:{}}],pats:[{len:-4,st:[{n:[300,'q',50],l:-2,v:1e9}],ln:[{k:'nope'}]},'z'],G:{vol:1e9,rs:'x',dt:-3,arpM:99},cur:99,snd:-7,bpm:'fast',pd:{scale:'?',style:3},locks:7,chr:4};
  for(const [n,v] of [['nonsense',junk],['cut off text','{"v":1,"S":[{"P":{"po1'],['another shape',{v:9,S:{}}]]){
    const r=await rack(NEW,{'waw64.rack.v1':v});await r.add('wawaaba');await sleep(700);const f=r.fr('wawaaba');await r.tap(['wawaaba'],'pwr');
    const st=await f.evaluate(()=>{const bad=[];for(const s of S.S)for(const k in P0)if(!isFinite(s.P[k])||Math.abs(s.P[k])>36)bad.push(k);return[S.S.length,S.pats.length,bad.join(),S.G.vol,S.cur,S.snd]});
    await f.evaluate(()=>{S.snd=2;renderSound();sendSnd()}).catch(()=>{});await r.ev(async()=>{const a=RACK_HOST._dbg().D.wawaaba.adapter;await a.prepare();RACK_HOST.wake('wawaaba');for(const n of [45,52,60,64])a.noteIn('on',n,127,RACK_HOST.ctx.currentTime+.02)});await sleep(400);const pk=await r.ev(()=>Math.max(...__T.wawaaba.map(x=>x[1])));
    ok(st[0]===16&&st[1]===8&&!st[2]&&st[3]<=1&&pk<1.3&&isFinite(pk),'a damaged state ('+n+') opens and stays quiet enough: '+JSON.stringify(st)+' peak '+pk.toFixed(2));await r.close()}}

async function render(){
  const r=await rack(NEW);await r.add('wawaaba');const f=r.fr('wawaaba');await sleep(700);await pat(f);
  // the rest of the default patch stays silent: its patterns are blank
  await f.evaluate(()=>{const s=cur();Object.assign(s.P,{um:1,uc:3,rnd:0});for(let i=0;i<13;i++)s.M[mi(8,i)]=0;sendSnd();saveNow()}).catch(()=>{});await sleep(600);
  await r.ev(()=>{const G=RACK_HOST._dbg();G.st.recLen=4;G.recButton();G.play()});const takes=async n=>{for(let i=0;i<150;i++){if(await r.ev(()=>RACK_HOST._dbg().rec.takes.length)>=n)return true;await sleep(200)}return false};
  const a=await takes(1);await r.ev(()=>RACK_HOST._dbg().stop());await sleep(600);await r.ev(()=>RACK_HOST._dbg().renderTake());const b=await takes(2);
  const e=a&&b?await r.ev(async()=>{const o=[];for(const t of RACK_HOST._dbg().rec.takes){const u=new Uint8Array(await t.blob.arrayBuffer());let k=0;const v=new DataView(u.buffer);const at=(()=>{for(let i=0;i<u.length-8;i++)if(u[i]===100&&u[i+1]===97&&u[i+2]===116&&u[i+3]===97)return i+8;return -1})(),n=v.getUint32(at-4,true),B=v.getUint16(at-8-2,true);let s=0,c=0;
      const fm=(()=>{for(let i=0;i<at;i++)if(u[i]===102&&u[i+1]===109&&u[i+2]===116&&u[i+3]===32)return i+8;return -1})(),bits=v.getUint16(fm+14,true),by=bits>>3;for(let i=at;i+by<=at+n&&i+by<=u.length;i+=by){const x=bits===16?v.getInt16(i,true)/32768:bits===24?(u[i]|u[i+1]<<8|v.getInt8(i+2)<<16)/8388608:v.getFloat32(i,true);s+=x*x;c++}o.push(10*Math.log10(s/c+1e-12))}return o}):[0,-99];
  ok(a&&b&&e[0]>-60&&near(e[0],e[1],1),'a render matches the live take ('+e.map(x=>x.toFixed(2))+' dB)');await r.close()}
const only=process.env.PART;if(only){await {playing,own,resting,damaged,render}[only]();await closeAll()}
await Promise.all([playing(),own()]);await resting();await Promise.all([damaged(),render()]);
await closeAll();
