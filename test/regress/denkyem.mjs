// DEN-22: a step lane cleared while it plays gives its knob back.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('denkyem');const f=r.fr('denkyem');await sleep(800);
await f.evaluate(()=>{P().ln[0].k='cut';P().ln[0].v[0]=.05;sendPat();renderSeq()});
const got=await f.evaluate(async()=>{const mod=await WebAssembly.compile(BYTES),E=ENG.create(48000,mod);E.cf=0;const L=new Float32Array(128),R=new Float32Array(128),run=n=>{for(let i=0;i<n;i++)E.process(L,R,128)};
  const p=clone(P());E.msg({t:'all',S:{bpm:126,pats:[p]},P:cur().P,M:cur().M,G:S.G});E.msg({t:'play',pat:0});run(100);const locked=E.E.cut;
  p.ln[0].v.fill(null);E.msg({t:'pat',i:0,p:clone(p)});E.msg({t:'p',k:'cut',v:.9});run(1600);return{locked,after:E.E.cut}});
ok(got.locked!==.9&&got.after===.9,'after Clear the Cutoff knob is heard again ('+JSON.stringify(got)+')');
await closeAll();
