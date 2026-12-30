// OHE-97: painting, notes in and out, starting midway, rack key and swing, automated knobs, a machine plugged in, Duplicate, a session with a
// sound of its own, pictures in and out, a render against a live take, a missing sound and a damaged saved state.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const db=x=>10*Math.log10(x+1e-12), near=(a,b,d)=>Math.abs(a-b)<=d, ID='oheneaniwa';
const lvl=(r,id,ms=250)=>r.ev(async([id,ms])=>{const T=__T[id];const n=T.length;await new Promise(z=>setTimeout(z,ms));const a=T.slice(n);return a.reduce((s,x)=>s+x[2],0)/Math.max(1,a.length)},[id,ms]);
const ad=(r,f,a)=>r.ev(([id,f,a])=>new Function('a','x','H','return ('+f+')')(RACK_HOST._dbg().D[id].adapter,a,RACK_HOST),[ID,f,a]);
// one tone a step, going up a semitone each time (row 24 + step: C3 and up)
const stairs=f=>f.evaluate(()=>{const p=S.pics[S.cur]=newPic();Object.assign(p.P,{edge:0,lvl:.8});for(let s=0;s<16;s++)for(let x=0;x<10;x++)p.d[(s*16+x)*H+24+s]=0xff;sendPic();renderAll()});
const hold=(f,row=36)=>f.evaluate(row=>{const p=S.pics[S.cur]=newPic();for(let x=0;x<W;x++)p.d[x*H+row]=0xff;sendPic();renderAll()},row);

async function playing(){
  const r=await rack(NEW);await r.add(ID);const f=r.fr(ID);await sleep(700);
  ok(await f.evaluate(()=>S.pics.every(p=>!p.d.some(v=>v))),'a new one in the rack has blank pictures');
  await r.tap([ID]);await ad(r,'a.prepare()');await hold(f);await sleep(200);
  const note=(k,n)=>ad(r,"a.noteIn(x[0],x[1],100,H.ctx.currentTime+.02)",[k,n]);
  await note('on',60);await sleep(200);const on=db(await lvl(r,ID));
  const au=(k,v)=>ad(r,"a.autoSend([x[1]==null?[x[0],null]:[x[0],H.ctx.currentTime*H.ctx.sampleRate,x[1],0]])",[k,v]);
  const s0=await f.evaluate(()=>pack());await au('lvl',.2);await sleep(150);const lo=db(await lvl(r,ID));await au('lvl',null);await sleep(150);const bk=db(await lvl(r,ID));
  await note('off',60);await sleep(700);const off=db(await lvl(r,ID));
  ok(on>-50&&off<-90,'a note in plays the picture, and it ends when let go ('+on.toFixed(0)+' / '+off.toFixed(0)+' dB)');
  ok(on-lo>10&&near(on,bk,1)&&await f.evaluate(()=>pack())===s0,'an automated level moves the sound, comes back, and leaves the saved state alone ('+[on,lo,bk].map(x=>x.toFixed(1))+')');
  await stairs(f);await sleep(200);
  await r.ev(id=>{const H=RACK_HOST;window.__N=[];const o=H.notesOut;H.notesOut=(i,e)=>{if(i===id)__N.push(e);return o&&o.call(H,i,e)};H._dbg().D[id].adapter.noteListen(true)},ID);await sleep(200);
  const run=async(since,ms=1300)=>{await r.ev(id=>RACK_HOST.wake(id),ID);await r.tap([ID]);/* a rest unplugs the tap */return r.ev(async([id,since,ms])=>{__N.length=0;__T[id].length=0;const A=RACK_HOST._dbg().D[id].adapter,sr=RACK_HOST.ctx.sampleRate,t=RACK_HOST.ctx.currentTime+.15;await A.start(t,since,0,since);await new Promise(z=>setTimeout(z,ms));A.stop();await new Promise(z=>setTimeout(z,150));let q=0,ons=[];for(const[fr,p]of __T[id]){if(p>.03&&q<=.03)ons.push(+(fr/sr-t-RACK_HOST.lineUp()/sr).toFixed(4))/* it waits for the slowest machine, so that what is plugged in lands with it */;q=p}return{n:__N.filter(e=>e.k==='on').map(e=>[e.n,+(e.t-t).toFixed(4)]),ons}},[ID,since,ms])};
  const spp=await r.ev(()=>60/RACK_HOST._dbg().st.bpm/4),q=await run(0);ok(q.n.length>5&&q.n.every(([n,t],i)=>n===48+i&&near(t,i*spp,.002)),'its marks go out as notes, on the grid ('+JSON.stringify(q.n.slice(0,3))+')');
  ok(q.ons.length>5&&q.ons.every((t,i)=>near(t,i*spp,.005)),'and are heard on the grid ('+q.ons.slice(0,4)+')');
  const m=await run(6);ok(m.n.length>3&&m.n[0][0]===54&&near(m.n[0][1],0,.002),'started midway it begins on step 7 ('+JSON.stringify(m.n.slice(0,2))+')');
  await ad(r,'a.swing(.3)');const w=await run(0);await ad(r,'a.swing(0)');ok(near(w.n[1][1],1.3*spp,.003)&&near(w.n[2][1],2*spp,.003)&&near(w.ons[1],1.3*spp,.005),'rack swing delays every second step ('+JSON.stringify([w.n.slice(0,3),w.ons.slice(0,3)])+')');
  await ad(r,'a.keyMap(Array.from({length:128},(_,n)=>Math.min(127,n+2)),H.ctx.currentTime)');const y=await run(0,700);await ad(r,'a.keyMap(null,H.ctx.currentTime)');ok(y.n.length>2&&y.n[0][0]===50,'the rack key moves its rows ('+JSON.stringify(y.n.slice(0,2))+')');
  await sleep(1500);ok(db(await lvl(r,ID))<-100,'silent again after Stop');await r.close()}

async function hand(){
  const r=await rack(NEW);await r.add(ID);const f=r.fr(ID);await sleep(500);
  const res=await f.evaluate(async()=>{const o={},n=()=>cur().d.reduce((s,v)=>s+(v?1:0),0),ov=$('#ov'),b=ov.getBoundingClientRect(),ev=(t,x,y)=>ov.dispatchEvent(new PointerEvent(t,{pointerId:1,button:0,clientX:b.left+x*b.width,clientY:b.top+y*b.height,bubbles:true}));ov.setPointerCapture=()=>{};
    const drag=()=>{ev('pointerdown',.2,.5);ev('pointermove',.3,.4);ev('pointermove',.5,.4);ev('pointerup',.5,.4)};
    for(const t of TOOLS.map(t=>t[0]).filter(t=>t!=='erase'&&t!=='mark')){cur().d.fill(0);S.br.tool=t;drag();o[t]=n()}
    cur().d.fill(0);S.br.tool='brush';drag();const full=n();S.br.tool='erase';drag();o.erase=full-n();$('#bUndo').click();o.undo=n()===full;$('#bRedo').click();o.redo=n()<full;
    cur().d.fill(0);S.br.tool='brush';S.br.snap=true;ev('pointerdown',.01,.5);ev('pointerup',.01,.5);const rows=new Set();cur().d.forEach((v,i)=>{if(v)rows.add(i%H)});const t=rowNotes(0,24,keyOf(S.key),null),y=[...rows][0];o.note=[n(),rows.size,SCALES.Minor.includes((t[y]-9+120)%12)];S.br.snap=false;
    S.br.tool='mark';ev('pointerdown',0,.4);ev('pointermove',.06,.6);ev('pointerup',.06,.6);clearA();o.cleared=n();U.sel=null;
    /* every operation on a full picture leaves a sound picture, and undo brings the old one back */S.pics[S.cur]=facPic(1,126,keyOf(S.key));sendPic();o.bad=[];for(const k in OP.OPS){const a=OP.enc(cur().d);mangle(k);if(cur().d.length!==W*H||!n())o.bad.push(k);swapU(U.undo,U.redo);if(OP.enc(cur().d)!==a)o.bad.push('undo '+k)}
    /* our own PNG comes back cell by cell */const a=OP.enc(cur().d);paint();const bl=await new Promise(r=>cv.toBlob(r,'image/png'));clearA();await loadImg(new File([bl],'OHE-97 x.png',{type:'image/png'}));o.png=OP.enc(cur().d)===a;
    const c=h('canvas',{width:64,height:64}),g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,64,64);g.fillStyle='#f00';g.fillRect(0,0,32,32);g.fillStyle='#fff';g.fillRect(32,32,32,32);await loadImg(new File([await new Promise(r=>c.toBlob(r))],'p.png',{type:'image/png'}));o.img=[cur().d[40*H+80],cur().d[200*H+20],cur().d[40*H+20]];
    await loadImg(new File(['x'],'no.png',{type:'image/png'}));o.noimg=$('#msg').textContent;return o});
  ok(['brush','line','over','spray','ball','hit'].every(k=>res[k]>5)&&res.over>res.brush&&res.erase>0&&res.undo&&res.redo,'every tool leaves its mark, and undo and redo work '+JSON.stringify(res).slice(0,130));
  ok(res.note[0]===14&&res.note[1]===1&&res.note[2],'Notes draws one step on a note of the key ('+res.note+')');ok(res.cleared===0,'Clear works on the marked area');ok(!res.bad.length,'all operations work and undo cleanly '+res.bad);
  ok(res.png,'a saved PNG opens as the same picture');ok(res.img[0]>>4===15&&(res.img[0]&15)===0||res.img[0]>>4===0,'an image: '+res.img);ok(res.img[1]===0xff,'white is loud on both sides');ok(/cannot read/.test(res.noimg),'a file that is no image is refused in words');
  // a tone of 440 Hz on the left, seen as a picture
  const see=await f.evaluate(async()=>{const n=44100,b=new ArrayBuffer(44+n*4),v=new DataView(b),s=(o,t)=>{for(let i=0;i<4;i++)v.setUint8(o+i,t.charCodeAt(i))};s(0,'RIFF');v.setUint32(4,36+n*4,true);s(8,'WAVE');s(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,44100,true);v.setUint32(28,176400,true);v.setUint16(32,4,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*4,true);for(let i=0;i<n;i++)v.setInt16(44+i*4,15000*Math.sin(2*Math.PI*440*i/44100),true);window.__wav=b;
    await seeSound(new File([b],'a.wav'));let m=0,y=0;for(let k=0;k<H;k++){const u=cur().d[128*H+k];if(u>m){m=u;y=k}}return[y,m>>4,m&15]});ok(see[0]===45&&see[1]>=14&&see[2]===0,'a sound becomes a picture at the right pitch and side ('+see+')');
  // plugged in: the picture lets through what is painted
  await r.add('denkyem');await sleep(300);await r.ev(()=>{const G=RACK_HOST._dbg();G.connect('denkyem','oheneaniwa','plug')});await sleep(700);await r.tap([ID]);
  const names=await f.evaluate(()=>RACK.plugged());ok(names.length===1,'another machine can be plugged in ('+names+')');
  const lev=async()=>{await r.ev(()=>{const G=RACK_HOST._dbg();G.D.denkyem.adapter.prepare();G.play()});await sleep(500);await r.ev(()=>RACK_HOST._dbg().D.denkyem.adapter.noteIn('on',48,110,RACK_HOST.ctx.currentTime+.02));await sleep(200);const x=db(await lvl(r,ID,400));await r.ev(()=>{const G=RACK_HOST._dbg();G.D.denkyem.adapter.noteIn('off',48,0,RACK_HOST.ctx.currentTime);G.stop()});await sleep(900);return x};
  await f.evaluate(()=>{const p=S.pics[S.cur]=newPic();p.vox=2;p.src='u:none';p.P.lvl=.8;p.d.fill(0xff);sendPic()});const full=await lev();await f.evaluate(()=>{cur().d.fill(0);sendPic()});const none=await lev();await f.evaluate(()=>{setP('dry',1)});const dry=await lev();ok(dry>-45,'and Dry lets it past a blank picture ('+dry.toFixed(0)+' dB)');ok(full>-45&&none<-80,'the picture filters it: painted '+full.toFixed(0)+' dB, blank '+none.toFixed(0)+' dB');await r.close()}

async function own(){
  const r=await rack(NEW);await r.add(ID);const f=r.fr(ID);await sleep(600);
  await f.evaluate(()=>{S.pics[0]=facPic(5,126,keyOf(S.key));cur().name='Mother';sendPic();renderAll();saveNow()});
  await r.ev(id=>{document.querySelector('.node[data-id="'+id+'"] .nh').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:300}));[...document.querySelectorAll('.menu button')].find(b=>/^Duplicate/.test(b.textContent)).click()},ID);
  await r.up([ID+'_2']);await sleep(700);const g=r.fr(ID+'_2');const two=await g.evaluate(()=>{const o=[cur().name,OP.enc(cur().d)];cur().d.fill(0);sendPic();saveNow();return o});
  ok(two[0]==='Mother'&&two[1].length>500&&await f.evaluate(()=>OP.enc(OP.dec(JSON.parse(localStorage.getItem(LS)).pics[0].d)))===two[1],'Duplicate brings the picture along and then keeps its own');
  const id=await f.evaluate(async()=>{const n=22050,b=new ArrayBuffer(44+n*2),v=new DataView(b),s=(o,t)=>{for(let i=0;i<4;i++)v.setUint8(o+i,t.charCodeAt(i))};s(0,'RIFF');v.setUint32(4,36+n*2,true);s(8,'WAVE');s(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,44100,true);v.setUint32(28,88200,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,12000*Math.sin(i*.0373),true);await loadSound(new File([b],'Mine.wav'));saveNow();return cur().src});
  ok(/^u:/.test(id),'a sound file becomes the voice ('+id+')');const bad=await f.evaluate(async()=>{await loadSound(new File([new Uint8Array(300)],'x.wav'));return $('#msg').textContent});ok(/cannot read/.test(bad),'a file that is no sound is refused in words');
  const s=await r.save();ok(s.idb['ohe97-rack']&&s.idb['ohe97-rack'].smp.length===1&&s.ls['ohe97.rack.v1'],'the session file carries the pictures and the sound');await r.close();
  const q=await rack(NEW);await q.open(s);await q.up([ID]);await sleep(900);const k=q.fr(ID),back=await k.evaluate(()=>[cur().src,US.has(cur().src),cur().name,$('#src').selectedOptions[0].textContent,OP.enc(cur().d).length]);ok(back[0]===id&&back[1]&&/Mine/.test(back[3])&&back[4]===two[1].length,'opened elsewhere, both are there ('+back+')');
  await q.ev(id=>RACK_HOST.wake(id),ID);await q.tap([ID]);await ad(q,'a.prepare()');await ad(q,"a.noteIn('on',60,110,H.ctx.currentTime+.02)");await sleep(300);ok(db(await lvl(q,ID,500))>-60,'and it sounds');
  await k.evaluate(()=>{const p=cur();p.src='u:gone123';p.sn='Lost one';sendPic();renderAll()});ok(/Lost one/.test(await k.evaluate(()=>$('#msg').textContent)),'a missing sound is named');await q.close()}

async function damaged(){
  const junk={v:1,pics:[null,5,{P:{lvl:1e9,tr:'x',blur:-4,trc:null},len:7,d:'r!!!',vox:99,map:-3,lo:900,src:{},wave:[1]},{d:'b'+'zzzz'.repeat(50000),vox:1,wave:Array(64).fill('q')},{d:'rAAAA'}],G:{vol:1e9,rs:'x',dt:-3},cur:99,bpm:'fast',key:{root:-9,scale:'toString'},br:{size:1e9,tool:'?',q:'x'}};
  for(const [n,v] of [['nonsense',junk],['cut off text','{"v":1,"pics":[{"P":{"lv'],['another shape',{v:9,pics:{}}]]){
    const r=await rack(NEW,{'ohe97.rack.v1':v});await r.add(ID);await sleep(600);const f=r.fr(ID);await r.tap([ID]);const s=await f.evaluate(()=>{const bad=[];for(const p of S.pics){for(const k in P0)if(!isFinite(p.P[k])||p.P[k]<PM[k][3]||p.P[k]>PM[k][4])bad.push(k);if(p.d.length!==W*H||!LENS.includes(p.len))bad.push('pic')}return[S.pics.length,bad.join(),S.cur,S.key.scale,S.bpm]});
    await f.evaluate(()=>{cur().d.fill(0xff);sendPic()});await ad(r,'a.prepare()');await ad(r,"[45,52,60,64].forEach(n=>a.noteIn('on',n,127,H.ctx.currentTime+.02))");await sleep(500);const pk=await r.ev(id=>Math.max(...__T[id].map(x=>x[1])),ID);ok(s[0]===8&&!s[1]&&pk<1.3&&pk>.001,'a damaged state ('+n+') opens, and a full picture stays in bounds: '+JSON.stringify(s)+' peak '+pk.toFixed(2));await r.close()}}

async function render(){
  const r=await rack(NEW);await r.add(ID);const f=r.fr(ID);await sleep(700);await f.evaluate(()=>{S.pics[0]=facPic(1,126,keyOf(S.key));sendPic();saveNow()});await sleep(500);
  await r.ev(()=>{const G=RACK_HOST._dbg();G.st.recLen=4;G.recButton();G.play()});const takes=async n=>{for(let i=0;i<150;i++){if(await r.ev(()=>RACK_HOST._dbg().rec.takes.length)>=n)return true;await sleep(200)}return false};
  const a=await takes(1);await r.ev(()=>RACK_HOST._dbg().stop());await sleep(600);await r.ev(()=>RACK_HOST._dbg().renderTake());const b=await takes(2);
  const e=a&&b?await r.ev(async()=>{const o=[];for(const t of RACK_HOST._dbg().rec.takes){const u=new Uint8Array(await t.blob.arrayBuffer());let k=0;const v=new DataView(u.buffer);const at=(()=>{for(let i=0;i<u.length-8;i++)if(u[i]===100&&u[i+1]===97&&u[i+2]===116&&u[i+3]===97)return i+8;return -1})(),n=v.getUint32(at-4,true),B=v.getUint16(at-8-2,true);let s=0,c=0;
      const fm=(()=>{for(let i=0;i<at;i++)if(u[i]===102&&u[i+1]===109&&u[i+2]===116&&u[i+3]===32)return i+8;return -1})(),bits=v.getUint16(fm+14,true),by=bits>>3;for(let i=at;i+by<=at+n&&i+by<=u.length;i+=by){const x=bits===16?v.getInt16(i,true)/32768:bits===24?(u[i]|u[i+1]<<8|v.getInt8(i+2)<<16)/8388608:v.getFloat32(i,true);s+=x*x;c++}o.push(10*Math.log10(s/c+1e-12))}return o}):[0,-99];ok(a&&b&&e[0]>-60&&near(e[0],e[1],1),'a render matches the live take ('+e.map(x=>x.toFixed(2))+' dB)');await r.close()}
const parts={playing,hand,own,damaged,render},only=process.env.PART;if(only){await parts[only]();await closeAll()}
await Promise.all([playing(),hand()]);await Promise.all([own(),damaged(),render()]);
await closeAll();
