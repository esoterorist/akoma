// FAW-60: the selected step after a paste, Tumble after a face picked by hand, a lock cleared away while playing.
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('fawohodie');const f=r.fr('fawohodie');await sleep(800);
const a=await f.evaluate(()=>{const c=s=>document.querySelector(s).click();c('#bPCopy');S.cur=1;S.pats[1]=blankPat(64);renderSeq();U.page=2;U.sel=40;renderSeq();c('#bPPaste');c('#bWrite');keyOn(60,.8);keyOff(60);
  return P().st.slice(0,P().len).some(s=>s.n.length)});
ok(a,'the note written after pasting a shorter pattern is inside it');
const got=await f.evaluate(()=>{const E=ENG.create(48000),seen=[];E.cf=0;E.emit=m=>{if(m.t==='face')seen.push(m.i)};
  const L=new Float32Array(128),R=new Float32Array(128),run=n=>{for(let i=0;i<n;i++)E.process(L,R,128)};
  E.msg({t:'G',k:'tum',v:1});E.msg({t:'G',k:'tumN',v:4});E.msg({t:'G',k:'mt',v:0});
  E.msg({t:'play',pat:0});run(400);E.msg({t:'stop'});E.msg({t:'face',i:0,now:true});seen.length=0;E.msg({t:'play',pat:0});run(240);return seen});
ok(got[0]===1,'after picking face 1 by hand, Tumble goes on to face 2 (got '+got[0]+')');
const lk=await f.evaluate(()=>{const E=ENG.create(48000);E.cf=0;const L=new Float32Array(128),R=new Float32Array(128),run=n=>{for(let i=0;i<n;i++)E.process(L,R,128)};
  const p=blankPat(16);p.st[0]={n:[60],l:1,v:100,f:0,k:{cut:.1}};E.msg({t:'pat',i:0,p:clone(p)});E.msg({t:'play',pat:0});run(100);const locked=!!E.lk;
  E.msg({t:'pat',i:0,p:blankPat(16)});run(100);return[locked,!!E.lk]});
ok(lk.join()==='true,false','clearing the playing pattern lets its lock go ('+lk+')');
await closeAll();
