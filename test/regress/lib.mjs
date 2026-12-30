// Shared by the regression checks beside it: rack(NEW) opens a fresh rack; closeAll() exits 1 when an ok() failed or a page threw.
import { chromium } from '../pw.mjs';
export const NEW=+process.argv[2]||8765;
let br;const all=[]; export const browser=async()=>br||(br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']}));
export const closeAll=async()=>{await Promise.race([br&&br.close(),new Promise(r=>setTimeout(r,3000))]);for(const e of all)ok(!e.length,'no page errors '+e.slice(0,3).join(' | '));process.exit(bad?1:0)};
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function rack(port,ls,pre){
  const c=await (await browser()).newContext({viewport:{width:1600,height:1000},acceptDownloads:true}), p=await c.newPage(), errs=[];all.push(errs);if(pre)await pre(c);
  p.on('pageerror',e=>errs.push('PE '+e.message+' '+(e.stack||'').split('\n')[1])); p.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))errs.push('CE '+m.text().slice(0,250))});
  p.on('response',r=>{if(r.status()>=400&&!/favicon/.test(r.url()))errs.push('HTTP '+r.status()+' '+r.url())});
  if(ls){await p.goto(`http://127.0.0.1:${port}/THIRD-PARTY-NOTICES.md`);await p.evaluate(ls=>{for(const k in ls)localStorage.setItem(k,typeof ls[k]==='string'?ls[k]:JSON.stringify(ls[k]))},ls);errs.length=0;}
  await p.goto(`http://127.0.0.1:${port}/index.html`,{waitUntil:pre?'commit':'load'}); await sleep(1500);
  const X={p,c,errs,ev:(f,a)=>p.evaluate(f,a),close:()=>c.close(),
    up:async(ids,ms=25000)=>{const t=Date.now();for(;;){const miss=await p.evaluate(ids=>{const D=window.RACK_HOST&&RACK_HOST._dbg&&RACK_HOST._dbg().D;return D?ids.filter(i=>!D[i]||!D[i].adapter):ids},ids);if(!miss.length)return true;if(Date.now()-t>ms)throw Error('not up: '+miss);await sleep(150)}},
    fr:id=>p.frames().find(f=>f.url().includes('/dev/'+(id.replace(/_\d$/,''))+(id==='hextrig'?'/':'.html'))&&(!/_\d$/.test(id)||f.url().includes('rack='+id))),
    add:async(...ids)=>{for(const m of ids){await p.evaluate(m=>{const H=RACK_HOST._dbg();H.ensureCtx();H.addNode(m);H.connect('clock',m)},m);await X.up([m])}},
    open:async sess=>{const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.evaluate(()=>{document.querySelector('#bSess').click();[...document.querySelectorAll('.menu button')].find(b=>/^Open session/.test(b.textContent)).click()})]);
      await fc.setFiles({name:'s.json',mimeType:'application/json',buffer:Buffer.from(typeof sess==='string'?sess:JSON.stringify(sess))});await sleep(500);
      const nav=p.waitForNavigation({timeout:20000}).catch(()=>{});await p.evaluate(()=>[...document.querySelectorAll('.menu button')].find(b=>/^Open it/.test(b.textContent)).click());await nav;await sleep(1500)},
    save:async()=>{const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.evaluate(()=>{document.querySelector('#bSess').click();[...document.querySelectorAll('.menu button')].find(b=>/^Save session/.test(b.textContent)).click()})]);const fs=await import('fs');return JSON.parse(fs.readFileSync(await dl.path(),'utf8'))},
    // A machine at rest (closed and silent for 2.5 s) is unplugged at 'in', and the tap with it: use at='pwr', just after it, when that can happen.
    // tap: record a machine channel (or the mix bus) with an AudioWorklet that keeps absolute frames
    tap:async(ids,at='in')=>p.evaluate(async([ids,at])=>{const G=RACK_HOST._dbg();const c=G.ensureCtx()||RACK_HOST.ctx;const cx=RACK_HOST.ctx;if(!window.__tapM){await cx.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('vtap',class extends AudioWorkletProcessor{process(i){const x=i[0];if(x&&x[0]){let p=0,e=0;for(let k=0;k<128;k++){const a=Math.abs(x[0][k]);if(a>p)p=a;e+=a*a}this.port.postMessage([currentFrame,p,e/128])}return true}})"],{type:'application/javascript'})));window.__tapM=1}
      window.__T=window.__T||{};for(const id of ids){const n=new AudioWorkletNode(cx,'vtap',{numberOfInputs:1,numberOfOutputs:1});const T=window.__T[id]=[];(window.__keep=window.__keep||[]).push(n);n.port.onmessage=e=>T.push(e.data);const src=id==='bus'?G.M.bus:G.D[id].ch[at];src.connect(n);n.connect(cx.destination)}},[ids,at]),
    // onsets of a tap, as rack 16ths
    ons:(id,th=0.02,gap=0.05)=>p.evaluate(([id,th,gap])=>{const T=window.__T[id],sr=RACK_HOST.ctx.sampleRate,o=[];let last=-9,q=0;for(const [f,pk] of T){const t=f/sr;if(pk>th&&pk>q*1.8&&t-last>gap){o.push(+RACK_HOST.map.posAt(t).toFixed(2));last=t}q=Math.max(pk,q*0.9)}return o},[id,th,gap]),
  };return X}
let bad=0;export const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++;return c};
