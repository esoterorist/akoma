/* WAW-64 engine. Oscillators, spectrum, filters and amp are WebAssembly (src/wawaaba/dsp.cc); envelope 2, the drawn envelope, LFOs, matrix,
   sequencer and effects are here. Runs in an AudioWorklet live, or on the main thread as a fallback. */
function WAW_ENGINE(){
'use strict';
const TAU=6.283185307179586,NV=8,MAXS=64,NPAT=8,NSND=16,NP=80;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const SRC=['env2','drawn','lfo1','lfo2','amp','vel','key','whl','rnd','k1','k2','k3','k4'],NSRC=13;
const DST=['pit','po1','wa1','sa1','po2','wa2','sa2','cu1','cu2','a1','a2','a3','a4'],NDST=13,NFX=9;
const ASG=['re1','re2','wb1','wb2','sb1','sb2','l1','l2','ls','ln','pit1','pit2','ua','uw','lr1','lr2','ed','gd','dr1','dr2','sh1','sh2','ts','pan','amp','dly','rev'];
const P0={po1:0,l1:.8,o1:0,f1:0,wt1:0,wa1:0,wb1:.5,st1:0,sa1:0,sb1:.5,mm1:0,mr1:.3,my1:0,sm1:0,eg1:0,
  po2:0,l2:0,o2:0,f2:0,wt2:0,wa2:0,wb2:.5,st2:0,sa2:0,sb2:.5,mm2:0,mr2:.3,my2:0,sm2:0,eg2:0,
  ls:0,os:1,ts:0,ds:1, ln:0,cn:.5,nm:0, uc:1,um:0,ua:.3,uw:.5,ub:1,
  fy1:2,cu1:.8,re1:.15,dr1:0,ky1:.3,en1:0,sh1:0, fy2:0,cu2:.5,re2:.15,dr2:0,ky2:.3,en2:0,sh2:0, lk:0,rt:0,
  ea:0,ed:.55,es:.7,er:.4,eac:.2,edc:.6,erc:.6,vA:.5, ga:0,gd:.5,gs:0,gr:.4,gac:.2,gdc:.6,grc:.6,g0:0,g1:1,g2:0,gm:0,
  dl:.5,dy:1,dp:0,dq:0, lr1:.45,lw1:0,ly1:0,lt1:0,lh1:.5,lo1:0,lf1:0,lg1:0, lr2:.3,lw2:5,ly2:0,lt2:0,lh2:.5,lo2:0,lf2:0,lg2:0,
  md:0,gl:0,wid:.3, x1:0,xa1:.35,xb1:.4,xm1:.4, x2:0,xa2:.5,xb2:.5,xm2:.4, dly:0,rev:0,lvl:.5, k1:0,k2:0,k3:0,k4:0, a1:0,a2:2,a3:12,a4:24};
const DISC=['o1','o2','wt1','wt2','st1','st2','mm1','mm2','my1','my2','sm1','sm2','eg1','eg2','os','ds','nm','uc','um','fy1','fy2','lk','rt','gm','dy','dp','dq','lw1','ly1','lt1','lg1','lw2','ly2','lt2','lg2','md','x1','x2','a1','a2','a3','a4'];
const BIP=['f1','f2','en1','en2','eac','edc','erc','gac','gdc','grc'];
const G0={vol:.8,tune:0,dt:2,dfb:.45,rs:.5,arp:0,arpM:0,arpO:1,arpR:2,spice:0,seed:1};
const DIV=[1,2,3,4,6,8],LSYNC=[128,64,32,16,8,6,4,3,2,1,.5],DLEN=[1,2,3,4,6,8,16,32,64,128];
const EFLAT=[[0,1,.5],[1,0,0]];
const sat=x=>{if(x>3)return 1;if(x<-3)return -1;const x2=x*x;return x*(27+x2)/(27+9*x2)};
/* 0..1 along a curve: c > 0 starts fast, c < 0 starts slow */
const seg=(x,c)=>x<=0?0:x>=1?1:Math.abs(c)<.01?x:(1-Math.exp(-c*x))/(1-Math.exp(-c));
const tA=v=>.0004*Math.pow(2,v*14.6),tD=v=>.002*Math.pow(2,v*12.67);
/* two octaves down to two up; close to a simple ratio it is that ratio */
const RAT=[.25,1/3,.5,2/3,.75,1,1.25,4/3,1.5,2,2.5,3,3.5,4];
function ratio(v){const r=Math.pow(2,4*clamp(v,0,1)-2);for(const q of RAT)if(Math.abs(r/q-1)<.018)return q;return r}
function blankPat(len){return{len:len||16,sw:50,st:Array.from({length:MAXS},()=>({n:[],l:1,v:100,r:1})),ln:Array.from({length:4},()=>({k:'',v:Array(MAXS).fill(null)}))}}
/* Spice: what the dice do to step i. The same seed always gives the same answer, so a throw you like can be kept in the pattern */
function spice(seed,i,amt){let h=(Math.imul(seed|0,374761393)+Math.imul(i+1,668265263))|0;const r=()=>{h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return(h>>>0)/4294967296};r();
  const o={mute:r()<amt*.28,oct:0,len:1,v:1,rat:1},q=r();if(q<amt*.3)o.oct=q<amt*.2?12:-12;o.v=1-(r()*.55*amt);const z=r();if(z<amt*.45)o.len=.35+r()*.5;if(r()<amt*.24)o.rat=r()<.6?2:r()<.6?3:4;return o}

/* ---------- effects: two insert slots, each with Time, Intensity and Amount ---------- */
const FXN=['Off','Chorus','Phaser','Flanger','Ensemble','Drive','Fold','Crush','Tilt EQ'];
class Fx{constructor(sr){this.sr=sr;this.N=8192;this.b=[new Float32Array(8192),new Float32Array(8192)];this.i=0;this.ph=0;this.ty=0;this.a=.5;this.c=.5;this.m=0;this.ap=new Float32Array(16);this.lp=[0,0,0,0];this.h=[0,0];this.dn=1}
  clear(){this.b[0].fill(0);this.b[1].fill(0);this.ap.fill(0);this.lp.fill(0);this.h.fill(0)}
  tap(B,d){let p=this.i-d;if(p<0)p+=8192;const i=p|0,f=p-i;return B[i&8191]+(B[(i+1)&8191]-B[i&8191])*f}
  run(L,R,n,ty,a,c,m){if(ty!==this.ty){this.ty=ty;this.clear();this.m=0}if(!ty||(m<.002&&this.m<.002)){this.m=ty?m:0;return}
    const sr=this.sr,k=1/n,da=(a-this.a)*k,dc=(c-this.c)*k,dm=(m-this.m)*k,B0=this.b[0],B1=this.b[1],lp=this.lp,h=this.h,ap=this.ap;
    const lfo=ty===1?.12*Math.pow(2,a*5.6):ty===2?.05*Math.pow(2,a*7):ty===3?.04*Math.pow(2,a*7):.35;
    for(let j=0;j<n;j++){this.a+=da;this.c+=dc;this.m+=dm;const A=this.a,C=this.c,M=this.m,l=L[j],r=R[j];let wl,wr;
      this.ph+=lfo/sr;if(this.ph>=1)this.ph-=1;const p=this.ph;
      if(ty===1){B0[this.i]=l;B1[this.i]=r;const s1=Math.sin(TAU*p),s2=Math.sin(TAU*(p+.25)),d=(.0008+.004*C)*sr;
        wl=this.tap(B0,.008*sr+d*s1)*.75+this.tap(B1,.0115*sr-d*s2)*.45;wr=this.tap(B1,.0085*sr-d*s1)*.75+this.tap(B0,.012*sr+d*s2)*.45;
        L[j]=l*(1-M*.35)+wl*M;R[j]=r*(1-M*.35)+wr*M}
      else if(ty===2){for(let s=0;s<2;s++){const x=s?r:l,w=Math.sin(TAU*(p+s*.18)),fc=320*Math.pow(2,2.1*(w+1)),g=Math.tan(Math.PI*Math.min(.45,fc/sr)),q=(1-g)/(1+g);let v=x+sat(h[s])*C*.88;
          for(let u=0;u<6;u++){const o=s*6+u,y=-q*v+ap[o];ap[o]=v+q*y;v=y}h[s]=v;if(s)R[j]=r*(1-M*.5)+v*M*.6;else L[j]=l*(1-M*.5)+v*M*.6}}
      else if(ty===3){const s1=.5+.5*Math.sin(TAU*p),s2=.5+.5*Math.sin(TAU*(p+.2));wl=this.tap(B0,(.0006+.0062*s1)*sr);wr=this.tap(B1,(.0006+.0062*s2)*sr);
        B0[this.i]=sat(l+wl*C*.9);B1[this.i]=sat(r+wr*C*.9);L[j]=l*(1-M*.3)+wl*M*.8;R[j]=r*(1-M*.3)+wr*M*.8}
      else if(ty===4){B0[this.i]=(l+r)*.5;wl=0;wr=0;for(let v=0;v<6;v++){let q=p*(1+.13*v)+v*.167;q-=q|0;const t=Math.sin(TAU*q),d=(.007+.0024*v)*sr+t*A*A*.0042*sr,y=this.tap(B0,Math.max(2,d));if(v&1)wr+=y;else wl+=y}
        lp[0]+=(wl-lp[0])*.12;lp[1]+=(wr-lp[1])*.12;wl=(wl-lp[0]*(C*2-1>0?C*2-1:0))*.5;wr=(wr-lp[1]*(C*2-1>0?C*2-1:0))*.5;L[j]=l*(1-M*.5)+wl*M;R[j]=r*(1-M*.5)+wr*M}
      else if(ty===5){const g=1+A*A*24,bi=.12*A,nl=1/(.5+.5*Math.sqrt(g));wl=(sat(l*g+bi)-sat(bi))*nl*1.4;wr=(sat(r*g+bi)-sat(bi))*nl*1.4;const kc=Math.min(1,.08*Math.pow(2,C*4));lp[0]+=(wl-lp[0])*kc;lp[1]+=(wr-lp[1])*kc;L[j]=l+(lp[0]-l)*M;R[j]=r+(lp[1]-r)*M}
      else if(ty===6){const g=1+A*A*14,o=C*.6;wl=Math.sin((l*g+o)*1.5708)-Math.sin(o*1.5708);wr=Math.sin((r*g+o)*1.5708)-Math.sin(o*1.5708);L[j]=l+(wl*.6-l)*M;R[j]=r+(wr*.6-r)*M}
      else if(ty===7){this.dn+=Math.pow(2,-6*A);if(this.dn>=1){this.dn-=1;const q=Math.pow(2,14-12*C);h[0]=Math.round(l*q)/q;h[1]=Math.round(r*q)/q}L[j]=l+(h[0]-l)*M;R[j]=r+(h[1]-r)*M}
      else{const kc=1-Math.exp(-TAU*200*Math.pow(2,A*4)/sr),t=(C-.5)*2*M,gl=Math.pow(2,-1.8*t),gh=Math.pow(2,1.8*t);lp[0]+=(l-lp[0])*kc;lp[1]+=(r-lp[1])*kc;L[j]=lp[0]*gl+(l-lp[0])*gh;R[j]=lp[1]*gl+(r-lp[1])*gh}
      this.i=(this.i+1)&8191}
    this.a=a;this.c=c;this.m=m}}

class Eng{
  constructor(sr,mod){this.sr=sr;this.frame=0;this.cf=null;this.emit=()=>{};
    const imp={};for(const i of WebAssembly.Module.imports(mod)){(imp[i.module]=imp[i.module]||{})[i.name]=()=>0}
    const w=this.w=new WebAssembly.Instance(mod,imp).exports;if(w._initialize)w._initialize();this.TL=w.init(sr)/64;/* floats one frame takes over all its band-limited copies */
    const B=w.memory.buffer;this.WP=new Float32Array(B,w.params(),NV*NP);this.WL=new Float32Array(B,w.outL(),128);this.WR=new Float32Array(B,w.outR(),128);this.WE=new Float32Array(B,w.envs(),NV);
    this.sid=[null,null,null,null];/* which table each of the four slots holds: oscillator o plays slot o or o + 2 */this.cid=[null,null];this.ld=[null,null];this.ps=null;this.wt=null;
    this.S={bpm:126,pats:Array.from({length:NPAT},()=>blankPat(16))};
    this.T=Object.assign({},P0);this.E=Object.assign({},P0);this.DE=EFLAT;this.M=new Float32Array(NSRC*NDST);this.G=Object.assign({},G0);this.D={};this.ov={};/* knobs the rack plays (see RackAuto in rack-client.js): "G.x" a global knob, anything else a knob of the sound, laid over it in mix() */
    this.av={};this.au=typeof RackAuto==='function'?new RackAuto(k=>k.startsWith('G.')?this.G[k.slice(2)]:this.T[k],(k,v)=>{if(k.startsWith('G.')){this.G[k.slice(2)]=v;return}if(this.au.m.has(k))this.av[k]=v;else delete this.av[k];this.dirty=true}):null;
    this.dirty=true;this.mdirty=true;this.ml=[];this.gl_=[];const L=()=>({p:0,h:0,g:0,w:0});
    this.v=Array.from({length:NV},(_,i)=>({i,on:false,gate:false,n:60,pn:60,vel:.8,id:0,src:0,born:0,t:0,rnd:0,es:0,ex:0,ev:0,eb:0,dx:0,L:[L(),L()],mp:[0,0],pos:[0,0],S:new Float32Array(NSRC),O:new Float32Array(NDST+ASG.length)}));
    this.gL=[L(),L()];this.wheel=0;this.whl=0;this.lean=false;
    this.rr=0;this.stack=[];this.pm=0;this.held=[];this.evq=[];this.uid=1;this.act=false;this.quiet=0;this.pk=0;this.fx=[new Fx(sr),new Fx(sr)];
    this.x={dly:0,rev:0,dT:0,dTT:0,dlpL:0,dlpR:0,dcL:0,dcR:0,vuT:0,vuK:''};
    const N=n=>new Float32Array(n);this.dN=Math.ceil(sr*2.2);this.dL=N(this.dN);this.dR=N(this.dN);this.di=0;const k=sr/44100;
    this.rl=[2311,2999,3697,4273].map(n=>N(Math.round(n*k)));this.ri=[0,0,0,0];this.rlp=[0,0,0,0];this.ap=[151,367,113,283].map(n=>N(Math.round(n*k)));this.api=[0,0,0,0];
    this.q={playing:false,cur:0,queued:-1,cnt:0,tot:0,nextTick:0,stepLen:sr*60/126/4,rk:null,rkS:0,stopF:null,cueF:null,cueP:0,aTick:0,aLen:sr*60/126/4,aCnt:0,ai:0,aw:0};
    this.km=null;this.kmQ=[];this.ext=false;this.xd=false;this.xb=false;this.nout=false;this.mix()}
  /* everything silent and empty: the page's own copy of the engine uses this between two measurements */
  reset(){this.allOff(true);this.evq=[];this.fx.forEach(f=>f.clear());this.dL.fill(0);this.dR.fill(0);for(const b of this.rl)b.fill(0);for(const b of this.ap)b.fill(0);this.rlp.fill(0);this.x.dcL=this.x.dcR=0;this.pk=0;this.whl=this.wheel=0;this.act=false}
  mix(){const E=Object.assign(this.E,this.T);for(const k in this.ov)E[k]=this.ov[k];for(const k in this.av)E[k]=this.av[k];const D=this.D,sr=this.sr;
    D.at=sr*tA(E.ea);D.rt=sr*tD(E.er);D.ga=sr*tA(E.ga);D.gd=sr*tD(E.gd);D.gr=sr*tD(E.gr);
    D.gK=E.gl<.01?1:1-Math.exp(-16*2.5/(sr*E.gl*E.gl*1.5));this.dirty=false}
  /* echo and room are one for the whole machine, so only the wheel and the macros can play them */
  mlist(){this.ml=[];this.gm_=[];for(let s=0;s<NSRC;s++)for(let d=0;d<NDST;d++){const a=this.M[s*NDST+d];if(Math.abs(a)<=.004)continue;this.ml.push([s,d,a]);if(d>=NFX&&(s===7||s>8))this.gm_.push([s,d-NFX+1,a])}this.mdirty=false}
  /* ---------- tables ---------- */
  /* a table arrives: into the slot its oscillator is not playing. In one go while silent, in pieces while notes sound */
  tab(m){const o=m.o|0;if(this.cid[o]===m.id&&!this.ld[o])return;this.ld[o]={id:m.id,F:m.F,ratio:m.ratio,d:m.d,pr:m.pr,at:0,s:-1};this.feed()}
  feed(){for(let o=0;o<2;o++){const l=this.ld[o];if(!l||this.w.busy(o))continue;if(l.s<0){l.s=this.w.slotOf(o)===o?o+2:o;this.sid[l.s]=null;this.w.tabMeta(l.s,l.F,l.ratio);l.D=new Float32Array(this.w.memory.buffer,this.w.tabData(l.s),l.d.length);l.R=new Float32Array(this.w.memory.buffer,this.w.tabParts(l.s),l.pr.length)}
      const N=l.d.length,all=!this.act,to=all?N:Math.min(N,l.at+49152);if(l.at<N){l.D.set(l.d.subarray(l.at,to),l.at);l.at=to;if(!all&&l.at<N)break}
      if(!l.pdone){l.R.set(l.pr);l.pdone=true}this.sid[l.s]=l.id;l.done=true;if(!all)break}
    this.swap()}
  swap(){const W=this.ps?this.ps.T:this.wt;if(!W)return;for(let o=0;o<2;o++){const l=this.ld[o];if(W[o]===this.cid[o]&&!(l&&l.id===W[o]))continue;if(!l||l.id!==W[o]||!l.done)return}
    for(let o=0;o<2;o++){const l=this.ld[o];if(l&&l.done&&l.id===W[o]){this.w.use(o,l.s,this.act?1:0);this.cid[o]=l.id;this.ld[o]=null}}
    this.wt=null;if(this.ps){const m=this.ps;this.ps=null;this.setSound(m)}}
  /* ---------- voices ---------- */
  start(v,n,vel,id,src,retrig){const E=this.E,was=v.on;v.n=n;v.vel=vel;v.id=id;v.src=src;v.gate=true;v.on=true;v.born=this.frame;
    if(!was||retrig){if(!was||E.md===0)v.pn=E.gl<.01||this.lastN==null?n:this.lastN;v.t=0;v.rnd=Math.random()*2-1;this.w.fresh(v.i,E.um===1?1:0);this.w.gate(v.i,1);v.S.fill(0);
      v.es=1;v.ex=0;v.eb=E.g0;v.ev=E.ga<.012?E.g1:E.g0;v.dx=0;v.mp[0]=v.mp[1]=0;for(let k=0;k<2;k++){const l=v.L[k];l.p=0;l.w=1;l.h=Math.random()*2-1;l.g=l.h}}
    this.act=true;this.quiet=0;this.ctlVoice(v,0)}
  sync(){if(this.dirty)this.mix();if(this.mdirty)this.mlist();if(this.E.md!==this.pm){this.pm=this.E.md;this.allOff(false)}}
  rel(v){v.gate=false;this.w.gate(v.i,4)}
  noteOn(n,vel,id,src){this.sync();const V=this.v,md=this.E.md|0;n=clamp(n|0,0,127);
    if(md===0){let v=null;for(const w of V)if(w.on&&w.gate&&w.n===n&&w.src===src){v=w;break}
      if(!v)for(let k=1;k<=NV;k++){const w=V[(this.rr+k)%NV];if(!w.on){v=w;break}}
      if(!v){let bs=1e18;for(const w of V){const s=(w.gate?1e12:0)+w.born;if(s<bs){bs=s;v=w}}}
      this.rr=v.i;this.start(v,n,vel,id,src,true)}
    else{const st=this.stack,re=md===1||st.length===0;st.push({n,vel,id,src});if(st.length>16)st.shift();this.start(V[0],n,vel,id,src,re);for(let i=1;i<NV;i++)if(V[i].gate)this.rel(V[i])}
    this.lastN=n}
  noteOff(id){const V=this.v,st=this.stack;let top=null;if(st.length){const i=st.findIndex(s=>s.id===id);if(i>=0)st.splice(i,1);top=st.length?st[st.length-1]:null}
    for(const v of V)if(v.on&&v.gate&&v.id===id){if(top&&this.E.md>0){v.n=top.n;v.id=top.id;v.src=top.src;this.lastN=top.n}else this.rel(v)}}
  allOff(hard){this.stack.length=0;for(const v of this.v){if(hard){v.on=false;v.gate=false;this.w.gate(v.i,0);this.w.kill(v.i)}else if(v.gate)this.rel(v)}}
  srcOff(src){this.stack=this.stack.filter(s=>s.src!==src);for(const v of this.v)if(v.on&&v.gate&&v.src===src)this.rel(v)}
  /* one step of an LFO's clock; the shape is read from it in lfoV */
  lfoT(l,k,dt,rm,sh){const E=this.E,r=clamp(E['lr'+k]+rm,0,1),sy=E['ly'+k]&&this.q.playing,per=LSYNC[Math.min(10,r*11|0)];
    if(sy&&!E['lt'+k]){const pos=this.q.tot-(this.q.nextTick-this.frame)/this.q.stepLen,np=((pos/per)%1+1)%1;if(np<l.p-.5||l.w)l.n=1;l.p=np}
    else{l.p+=(E['ly'+k]?this.sr/(per*this.q.stepLen):.02*Math.pow(2,r*11.3))*dt/this.sr;if(l.p>=1){l.p%=1;l.n=1}}
    l.w=0;if(l.n&&dt){l.g=l.h;l.h=Math.random()*2-1}l.n=0}
  lfoV(l,k,t){const E=this.E,w=E['lw'+k]|0,h=clamp(E['lh'+k],.02,.98),q=w<4?(l.p+E['lo'+k])%1:l.p,ph=q<h?.5*q/h:.5+.5*(q-h)/(1-h),f=E['lf'+k],fd=f<.01?1:Math.min(1,t/(this.sr*tD(f)));let y;
    switch(w){case 0:y=Math.sin(TAU*ph);break;case 1:y=ph<.25?4*ph:ph<.75?2-4*ph:4*ph-4;break;case 2:y=1-2*ph;break;case 3:y=ph<.5?1:-1;break;case 4:y=l.h;break;default:{const u=l.p*l.p*(3-2*l.p);y=l.g+(l.h-l.g)*u}}return y*fd}
  env2(v,dt,gd){const E=this.E,D=this.D;if(!v.es)return v.ev;v.ex+=dt/Math.max(16,v.es===1?D.ga:v.es===2?gd:D.gr);
    if(v.es===1){if(E.ga<.012||v.ex>=1){v.ev=E.g1;v.es=2;v.ex=0}else v.ev=v.eb+(E.g1-v.eb)*seg(v.ex,E.gac*7)}
    else if(v.es===2){v.ev=E.g1+(E.gs-E.g1)*seg(v.ex,E.gdc*7);if(E.gm===0){if(!v.gate){v.es=3;v.ex=0;v.eb=v.ev}}else if(v.ex>=1){v.es=3;v.ex=0;v.eb=v.ev}}
    else{v.ev=v.eb+(E.g2-v.eb)*seg(v.ex,E.grc*7);if(v.ex>=1){v.ev=E.g2;if(E.gm===2){v.es=1;v.ex=0;v.eb=E.g2}else v.es=0}}
    return v.ev}
  drawn(v,dt){const E=this.E,A=this.DE,n=A.length,T=E.dy?DLEN[Math.min(9,E.dl*10|0)]*(this.q.stepLen||this.sr*60/this.S.bpm/4):this.sr*.02*Math.pow(2,E.dl*10.6);v.dx+=dt/T;
    if(v.dx>=1){if(E.dp)v.dx%=1;else return A[n-1][1]}const x=v.dx;let i=0;while(i<n-2&&A[i+1][0]<=x+1e-6)i++;const a=A[i],b=A[i+1];if(E.dq)return a[1];return a[1]+(b[1]-a[1])*seg((x-a[0])/Math.max(1e-6,b[0]-a[0]),a[2]*7)}
  posOf(v,o,dt){const E=this.E,k=o+1,m=E['mm'+k]|0,p=E['po'+k];if(!m)return p;const r=E['mr'+k];v.mp[o]+=(E['my'+k]?1/(LSYNC[Math.min(10,r*11|0)]*this.q.stepLen):.01*Math.pow(2,r*10)/this.sr)*dt;const q=v.mp[o];
    if(m===1)return Math.min(1,p+q);if(m===2)return(p+q)%1;const z=(p+2*q)%2;return z>1?2-z:z}
  ctlVoice(v,dt){const E=this.E,D=this.D,G=this.G,S=v.S,O=v.O,P=this.WP,b=v.i*NP,X=NDST-1;/* O[X + k]: what the four free columns add to target k of ASG (from 1) */
    v.pn+=(v.n-v.pn)*(dt?D.gK:0);if(D.gK===1||Math.abs(v.n-v.pn)<.002)v.pn=v.n;v.t+=dt;const f1=v.L[0],f2=v.L[1];
    if(!E.lg1)this.lfoT(f1,1,dt,O[X+15]*.6,0);if(!E.lg2)this.lfoT(f2,2,dt,O[X+16]*.6,0);const mgd=O[X+18];
    S[0]=this.env2(v,dt,mgd?this.sr*tD(clamp(E.gd+mgd,0,1)):D.gd);S[1]=this.drawn(v,dt);S[2]=this.lfoV(E.lg1?this.gL[0]:f1,1,v.t);S[3]=this.lfoV(E.lg2?this.gL[1]:f2,2,v.t);S[4]=this.WE[v.i];S[5]=v.vel;S[6]=clamp((v.pn-60)/36,-1.5,1.5);S[7]=this.whl;S[8]=v.rnd;S[9]=E.k1;S[10]=E.k2;S[11]=E.k3;S[12]=E.k4;
    O.fill(0);for(let i=0;i<this.ml.length;i++){const m=this.ml[i],d=m[1],a=m[2];if(d===0)O[0]+=S[m[0]]*a*a*a*48;else if(d<NFX)O[d]+=S[m[0]]*a;else{const g=E['a'+(d-NFX+1)]|0;O[X+1+g]+=S[m[0]]*(g===10||g===11?a*a*a*48:a)}}
    const nt=v.pn+G.tune+O[0];
    P[b+3]=E.uc;P[b+4]=E.um;P[b+5]=clamp(E.ua+O[X+13],0,1);P[b+6]=clamp(E.uw+O[X+14],0,1);P[b+7]=E.ub;
    P[b+8]=clamp(nt-12*E.os,-24,136);P[b+9]=clamp(E.ls+O[X+9],0,1);P[b+10]=clamp(E.ts+O[X+23],0,1);P[b+11]=E.ds;P[b+12]=clamp(E.ln+O[X+10],0,1);P[b+13]=E.cn;P[b+14]=E.nm;P[b+15]=E.rt;
    P[b+16]=D.at;P[b+17]=E.eac*7;const med=O[X+17];P[b+18]=this.sr*tD(med?clamp(E.ed+med,0,1):E.ed);P[b+19]=E.edc*7;P[b+20]=E.es;P[b+21]=D.rt;P[b+22]=E.erc*7;
    for(let o=0;o<2;o++){const k=o+1,q=b+24+o*16,j=1+o*3,ps=this.posOf(v,o,dt)+O[j];v.pos[o]=ps;P[q]=clamp(nt+E['o'+k]+E['f'+k]+O[X+11+o],-24,136);const l=clamp(E['l'+k]+O[X+7+o],0,1);P[q+1]=l*l*1.25;P[q+2]=ps;P[q+3]=E['wt'+k];P[q+4]=clamp(E['wa'+k]+O[j+1],0,1);const wb=clamp(E['wb'+k]+O[X+3+o],0,1);P[q+5]=wb;
      P[q+6]=E['st'+k];P[q+7]=clamp(E['sa'+k]+O[j+2],0,1);P[q+8]=clamp(E['sb'+k]+O[X+5+o],0,1);P[q+9]=E['sm'+k];P[q+10]=E['eg'+k];P[q+11]=ratio(wb)}
    const e8=8*S[0],kf=(v.pn-60)/12,c1=E.cu1*9.97+E.en1*e8+E.ky1*kf+O[7]*8,c2=(E.lk?c1-E.ky1*kf-E.en1*e8+(E.cu2-.5)*9.97:E.cu2*9.97)+E.en2*e8+E.ky2*kf+O[8]*8;
    P[b+56]=E.fy1;P[b+57]=20*Math.pow(2,clamp(c1,-.3,10.2));P[b+58]=clamp(E.re1+O[X+1],0,1);P[b+59]=clamp(E.dr1+O[X+19],0,1);P[b+60]=clamp(E.sh1+O[X+21],0,1);
    P[b+64]=E.fy2;P[b+65]=20*Math.pow(2,clamp(c2,-.3,10.2));P[b+66]=clamp(E.re2+O[X+2],0,1);P[b+67]=clamp(E.dr2+O[X+20],0,1);P[b+68]=clamp(E.sh2+O[X+22],0,1);
    P[b]=(1-E.vA+E.vA*v.vel)*5*E.lvl*E.lvl*clamp(1+O[X+25],0,2);
    const pan=clamp((E.md?0:(v.i&1?1:-1)*(.35+.09*v.i))*E.wid*.9+O[X+24],-1,1),an=(pan+1)*.7853981634;P[b+1]=Math.cos(an);P[b+2]=Math.sin(an)}
  ctl(){const q=this.q,sr=this.sr,x=this.x;while(this.kmQ.length&&this.frame>=this.kmQ[0].f-.5)this.km=this.kmQ.shift().tab;
    if(this.ld[0]||this.ld[1]){if((this.frame&127)<16)this.feed()}
    if(this.au&&this.au.m.size)this.au.tick(this.frame);
    this.sync();const E=this.E;this.whl+=(this.wheel-this.whl)*.15;for(let k=0;k<2;k++)if(E['lg'+(k+1)])this.lfoT(this.gL[k],k+1,16,0,0);
    let on=0,gt=0;for(const v of this.v)if(v.on){this.ctlVoice(v,16);on|=1<<v.i;if(v.gate)gt|=1<<v.i}
    let md=0,mr=0;for(const[s,c,a]of this.gm_){const t=E['a'+c]|0;if(t<25)continue;const y=(s===7?this.whl:E['k'+(s-8)])*a;if(t===25)md+=y;else mr+=y}
    const dl=clamp(E.dly+md,0,1),rv=clamp(E.rev+mr,0,1);x.dly+=(dl*dl-x.dly)*.1;x.rev+=(rv*rv-x.rev)*.1;x.dTT=Math.min(this.dN-4,DIV[this.G.dt|0]*(q.stepLen||sr*60/this.S.bpm/4));if(!x.dT)x.dT=x.dTT;
    if(on||this.pk>2e-5){this.quiet=0;this.act=true}else if(++this.quiet>sr/16*.6)this.act=false;this.pk=0;
    if(--x.vuT<=0){x.vuT=sr/16/30|0;let k=gt+'.'+on,m=null;for(const v of this.v)if(v.on&&(!m||v.born>m.born))m=v;if(on||k!==x.vuK){x.vuK=k;this.emit({t:'vu',g:gt,o:on,s:m?Array.from(m.S):null,p:m?[m.pos[0],m.pos[1]]:null,w:m?[this.WP[m.i*NP+28],this.WP[m.i*NP+44],this.WP[m.i*NP+31],this.WP[m.i*NP+47]]:null,dx:m?m.dx:0})}}}
  /* ---------- messages ---------- */
  kmAt(n,f){let t=this.km;for(const k of this.kmQ)if(f>=k.f-.5)t=k.tab;return t&&t[n]!=null?t[n]:n}
  push(e){if(this.nout&&this.cf!=null&&!e.x&&(e.k==='on'||e.k==='off'))this.emit({t:'nout',k:e.k,n:e.n,v:e.k==='on'?Math.round(e.v*127):0,f:e.f+this.cf});
    const Q=this.evq;let i=Q.length;while(i>0&&Q[i-1].f>e.f)i--;Q.splice(i,0,e)}
  setSound(m){this.T=Object.assign({},P0,m.P);this.DE=m.E&&m.E.length>1?m.E:EFLAT;this.M.fill(0);const a=m.M||[];for(let i=0;i<this.M.length;i++)this.M[i]=+a[i]||0;if(this.au)this.au.reload(k=>k[1]!=='.');this.dirty=this.mdirty=true}
  msg(m){const q=this.q,S=this.S;switch(m.t){
      case'ext':this.ext=!!m.on;this.xd=!!m.dl;this.xb=!!m.bare;break;
      case'nout':this.nout=!!m.on;break;
      case'nin':{if(this.cf==null)break;const f=Math.max(this.frame,Math.round(m.at*this.sr-this.cf)),n=m.n|0;this.push(m.k==='on'?{f,k:'on',n,v:clamp((m.v|0)/127,.05,1),id:2e9+n,src:3,x:1}:{f,k:'off',n,id:2e9+n,x:1});break}
      case'km':if(m.at!=null&&this.cf!=null&&q.playing)this.kmQ.push({f:m.at*this.sr-this.cf,tab:m.tab});else{this.km=m.tab;this.kmQ=[]}break;
      case'all':this.S=m.S;this.G=Object.assign({},G0,m.G);if(this.au)this.au.reload(k=>k[1]==='.');this.ps=m;this.swap();break;
      case'snd':this.ps=m;this.swap();break;
      case'tab':this.tab(m);break;
      case'T':if(this.ps)this.ps.T=m.T;else{this.wt=m.T;this.swap()}break;
      case'E':if(this.ps)this.ps.E=m.E;this.DE=m.E;break;
      case'lean':this.lean=!!m.on;this.w.lean(m.on?1:0);break;
      case'au':if(this.au)this.au.put(m.L.map(o=>o[1]==null?o:[o[0],o[1]-(this.cf||0),o[2],o[3]]),this.frame,this.sr);break;
      case'p':if(this.ps)this.ps.P[m.k]=m.v;this.T[m.k]=m.v;if(this.au)this.au.own(m.k,m.v);this.dirty=true;break;
      case'm':if(this.ps)this.ps.M[m.i]=m.v;this.M[m.i]=m.v;this.mdirty=true;break;
      case'whl':this.wheel=clamp(+m.v||0,0,1);break;
      case'G':if(!(this.au&&this.au.own('G.'+m.k,m.v)))this.G[m.k]=m.v;if(m.k==='arp'&&!m.v){this.held=[];this.srcOff(4)}break;
      case'pat':S.pats[m.i]=m.p;break;
      case'bpm':S.bpm=m.v;if(!q.playing){q.stepLen=this.sr*60/S.bpm/4;q.aLen=q.stepLen}break;
      case'play':this.play(m.pat);q.stopF=null;if(m.at!=null){if(this.cf!=null)this.startAt(m);else this.pend=m}break;
      case'stop':if(m.at!=null&&this.cf!=null&&q.playing)q.stopF=m.at*this.sr-this.cf;else this.stop();break;
      case'rsw':this.rsw=clamp(+m.v||0,0,.5);break;/* rack swing: 0 = the pattern's own */
      case'rk':if(this.cf==null)break;if(m.off){q.rk=null;q.rkS=0}else{q.rkS=m.spf;q.rk=(m.q||[]).map(x=>({f:x.f-this.cf,spf:x.spf}))}break;
      case'cur':if(!q.playing)q.cur=m.i;else q.queued=(m.i===q.cur?-1:m.i);break;
      case'cue':if(q.playing&&m.at!=null&&this.cf!=null){q.cueF=m.at*this.sr-this.cf;q.cueP=m.i|0}else{q.cur=m.i|0;q.queued=-1;this.emit({t:'patsw',i:q.cur})}break;
      case'kon':this.kon(m.n|0,clamp(+m.v||.8,.05,1));break;
      case'koff':this.held=this.held.filter(h=>h.n!==(m.n|0));this.noteOff(1e9+(m.n|0));break;
      case'panic':this.allOff(true);this.held=[];this.evq=this.evq.filter(e=>e.k!=='on');break}}
  kon(n,vel){const q=this.q;if(this.G.arp){if(!this.held.some(h=>h.n===n)){this.held.push({n,vel});if(this.held.length===1){q.ai=0;q.aw=0;if(!q.playing){q.aLen=this.sr*60/this.S.bpm/4;q.aTick=this.frame+8;q.aCnt=0}}}return}
    this.noteOn(n,vel,1e9+n,2)}
  /* ---------- transport + sequencer ---------- */
  play(pat){const q=this.q;if(pat!=null)q.cur=clamp(pat|0,0,NPAT-1);this.srcOff(1);this.srcOff(4);
    q.playing=true;q.cnt=0;q.tot=0;q.queued=-1;q.cueF=null;q.stepLen=this.sr*60/this.S.bpm/4;q.nextTick=this.frame+64;this.evq=this.evq.filter(e=>e.x);this.emit({t:'patsw',i:q.cur})}
  /* start on the rack's bar: if the audio thread only woke after that moment, join on the grid a few steps in instead of starting late */
  startAt(m){const q=this.q;q.nextTick=m.at*this.sr-this.cf;if(m.spf){q.rkS=m.spf;q.rk=(m.q||[]).map(x=>({f:x.f-this.cf,spf:x.spf}))}
    const sl=q.rkS||q.stepLen,late=this.frame+1-q.nextTick;const k=late>0?Math.ceil(late/sl):0,p=this.S.pats[q.cur];q.nextTick+=k*sl;q.tot=k;q.cnt=(k+(m.since|0))%(p?p.len:16)/* m.since = 16ths the pattern has already run when a song starts midway */}
  stop(){const q=this.q;q.playing=false;this.pend=null;this.evq=this.evq.filter(e=>e.x&&e.k!=='tick');this.srcOff(1);this.srcOff(4);this.ov={};this.dirty=true;
    if(this.nout&&this.cf!=null)this.emit({t:'nout',k:'off',n:null,v:0,f:this.frame+this.cf});q.aTick=this.frame+8;q.aCnt=0;this.kmQ=[];this.emit({t:'pos',pl:false})}
  genStep(){const q=this.q,S=this.S,G=this.G;
    if(q.cueF!=null&&q.nextTick>=q.cueF-2){q.cur=clamp(q.cueP,0,NPAT-1);q.cueF=null;q.queued=-1;q.cnt=0;this.emit({t:'patsw',i:q.cur})}
    let p=S.pats[q.cur];if(q.cnt>=p.len){q.cnt=0;if(q.queued>=0){q.cur=q.queued;q.queued=-1;p=S.pats[q.cur];this.emit({t:'patsw',i:q.cur})}}
    while(q.rk&&q.rk.length&&q.nextTick>=q.rk[0].f-1)q.rkS=q.rk.shift().spf;
    const stepLen=q.rkS||this.sr*60/S.bpm/4;q.stepLen=stepLen;const tick=q.nextTick,base=tick+(this.rsw&&q.rkS?(q.tot&1)*this.rsw*stepLen:(q.cnt&1)?(clamp(p.sw,50,75)-50)/50*stepLen:0),st=p.st[q.cnt];
    this.push({f:base-.5,k:'tick',s:q.cnt,pat:q.cur,x:1});
    if(st&&st.n&&st.n.length){const z=G.spice>0?spice(G.seed,q.cnt,G.spice):null;if(!z||!z.mute){const rat=clamp(Math.max(st.r|0,z?z.rat:1),1,4),full=(Math.max(1,st.l|0)-.12)*(z?z.len:1),vel=clamp((st.v||100)/127*(z?z.v:1),.05,1);
        for(let j=0;j<rat;j++){const f0=base+j*stepLen/rat,off=rat>1?f0+stepLen/rat*.7:base+full*stepLen;
          for(const n0 of st.n){const n=clamp(this.kmAt(n0,base)+(z?z.oct:0),0,127),id=this.uid++;this.push({f:f0,k:'on',n,v:vel*(j?.82:1),id,src:1});this.push({f:off,k:'off',n,id})}}}}
    this.arpStep(this.rsw&&q.rkS?base:tick,stepLen,q.tot);q.cnt++;q.tot++;q.nextTick=tick+stepLen}
  arpStep(base,stepLen,c){const G=this.G,H=this.held;if(!G.arp||!H.length)return;const per=[4,2,1,.5][G.arpR|0]||1,q=this.q;
    const fire=(t,ix)=>{let ns=H.map(h=>h.n);if(G.arpM!==4)ns.sort((a,b)=>a-b);const b0=ns.slice();for(let o=1;o<(G.arpO|0||1);o++)for(const n of b0)ns.push(n+12*o);const L=ns.length,z=G.spice>0?spice(G.seed,ix&15,G.spice):null;let i;
      if(G.arpM===6){for(const n0 of b0){const n=clamp(n0+12*(q.ai%(G.arpO|0||1)),0,127),id=this.uid++;if(!z||!z.mute){this.push({f:t,k:'on',n,v:H[0].vel,id,src:4});this.push({f:t+per*stepLen*.5,k:'off',n,id})}}q.ai++;return}
      if(G.arpM===3)i=Math.random()*L|0;else if(G.arpM===1)i=L-1-(q.ai++%L);else if(G.arpM===2&&L>1){const P=2*L-2,k=q.ai++%P;i=k<L?k:P-k}
      else if(G.arpM===5){/* walk: mostly on, sometimes back, sometimes the same again */const r=Math.random();q.aw=((q.aw+(r<.5?1:r<.75?-1:0))%L+L)%L;i=q.aw}else i=q.ai++%L;
      if(z&&z.mute)return;const vel=H[i%H.length].vel*(z?z.v:1),rat=z?z.rat:1,n=clamp(ns[i]+(z?z.oct:0),0,127);
      for(let j=0;j<rat;j++){const id=this.uid++,f=t+j*per*stepLen/rat;this.push({f,k:'on',n,v:vel,id,src:4});this.push({f:f+per*stepLen/rat*.55*(z?z.len:1),k:'off',n,id})}};
    if(per>=1){if(c%per===0)fire(base,c/per)}else{fire(base,c*2);fire(base+stepLen*.5,c*2+1)}}
  apply(e){switch(e.k){
    case'on':this.noteOn(e.n,e.v,e.id,e.src);break;
    case'off':this.noteOff(e.id);break;
    case'tick':{const p=this.S.pats[e.pat];
      /* another pattern starts from the knobs: what the last one's lanes left behind does not carry on into it */
      if(e.pat!==this.lp){this.lp=e.pat;this.ov={};this.dirty=true}
      if(p&&p.ln)for(const l of p.ln){if(!l.k||!(l.k in P0))continue;const v=l.v[e.s];if(v!=null){this.ov[l.k]=v;this.dirty=true}
        else if(l.r&&l.k in this.ov){/* Return: past its last point the lane lets the knob go */let m=e.s+1;while(m<p.len&&l.v[m]==null)m++;if(m>=p.len){delete this.ov[l.k];this.dirty=true}}}
      for(const k in this.ov)if(!p||!p.ln||!p.ln.some(l=>l.k===k&&l.v.some((v,i)=>i<p.len&&v!=null)/* a cleared lane lets go too */)){delete this.ov[k];this.dirty=true}this.emit({t:'pos',pl:true,s:e.s,pat:e.pat});break}}}
  /* ---------- audio ---------- */
  process(L,R,n,SL,SR){for(let a=0;a<n;a+=128){const m=Math.min(128,n-a);this.block(L.subarray(a,a+m),R.subarray(a,a+m),m,SL&&SL.subarray(a,a+m),SR&&SR.subarray(a,a+m));}}
  block(L,R,n,SL,SR){const sr=this.sr,q=this.q,V=this.v,x=this.x,G=this.G,evq=this.evq,W=this.w;
    if(this.pend&&this.cf!=null){const m=this.pend;this.pend=null;if(q.playing)this.startAt(m)}
    W.clearOut(n);let i=0;
    while(i<n){const f=this.frame;
      if(q.playing){if(q.stopF!=null&&q.nextTick>=q.stopF-1){if(f>=q.nextTick-1){q.stopF=null;this.stop()}}else while(q.playing&&f+16>=q.nextTick-q.stepLen*.98&&!(q.stopF!=null&&q.nextTick>=q.stopF-1))this.genStep()}
      else if(G.arp&&this.held.length){if(q.aTick<f-q.aLen*4)q.aTick=f;while(f>=q.aTick-64){this.arpStep(q.aTick,q.aLen,q.aCnt++);q.aTick+=q.aLen}}
      while(evq.length&&evq[0].f<=f)this.apply(evq.shift());
      if((f&15)===0)this.ctl();
      let m=Math.min(n-i,16-(f&15));if(evq.length){const d=Math.ceil(evq[0].f-f);if(d<m)m=Math.max(1,d)}
      if(this.act){for(const v of V)if(v.on&&W.render(v.i,m,i)===0){v.on=false;v.gate=false}W.adv(m)}
      i+=m;this.frame+=m}
    if(!this.act){L.fill(0);R.fill(0);if(SL)SL.fill(0);if(SR)SR.fill(0);return}
    L.set(n===128?this.WL:this.WL.subarray(0,n));R.set(n===128?this.WR:this.WR.subarray(0,n));
    const E=this.E;this.fx[0].run(L,R,n,E.x1|0,E.xa1,E.xb1,E.xm1);this.fx[1].run(L,R,n,E.x2|0,E.xa2,E.xb2,E.xm2);
    const ext=this.ext&&!!SL,xd=this.xd&&!!SR,bare=this.xb&&ext,dL=this.dL,dR=this.dR,dN=this.dN,RL=this.rl,RI=this.ri,RP=this.rlp,AP=this.ap,API=this.api;
    const vol=G.vol*G.vol*1.5,fb=G.dfb*.95,dlK=1-Math.exp(-TAU*4200/sr),t60=.4+G.rs*G.rs*9,rg=RL.map(b=>Math.pow(10,-3*b.length/(t60*sr))),rdK=1-Math.exp(-TAU*(2200+4000*(1-G.rs))/sr);
    for(let i=0;i<n;i++){let l=L[i],r=R[i],wl=0,wr=0;const s=(l+r)*.5,dIn=s*x.dly;
      if(xd)SR[i]=dIn*vol*1.6;else{x.dT+=(x.dTT-x.dT)*.0006;const di=this.di;let p=di-x.dT;if(p<0)p+=dN;const i0=p|0,fr=p-i0,i1=i0+1>=dN?0:i0+1,tl=dL[i0]+(dL[i1]-dL[i0])*fr,tr=dR[i0]+(dR[i1]-dR[i0])*fr;
        x.dlpL+=(tr-x.dlpL)*dlK;x.dlpR+=(tl-x.dlpR)*dlK;dL[di]=dIn+x.dlpL*fb+1e-18;dR[di]=x.dlpR*fb+1e-18;this.di=di+1>=dN?0:di+1;wl+=tl;wr+=tr;if(SR)SR[i]=0}
      const rIn=s*x.rev+(wl+wr)*.12*x.rev;
      if(ext)SL[i]=rIn*vol*2.2;else{if(SL)SL[i]=0;let a=rIn;for(let k=0;k<4;k++){const B=AP[k],j=API[k],d=B[j],y=d-a*.6;B[j]=a+y*.6;a=y;API[k]=j+1>=B.length?0:j+1}
        const o0=RL[0][RI[0]],o1=RL[1][RI[1]],o2=RL[2][RI[2]],o3=RL[3][RI[3]],h=(o0+o1+o2+o3)*.5;
        RP[0]+=((o0-h)*rg[0]-RP[0])*rdK;RP[1]+=((o1-h)*rg[1]-RP[1])*rdK;RP[2]+=((o2-h)*rg[2]-RP[2])*rdK;RP[3]+=((o3-h)*rg[3]-RP[3])*rdK;
        for(let k=0;k<4;k++){const B=RL[k];B[RI[k]]=a+RP[k]+1e-18;RI[k]=RI[k]+1>=B.length?0:RI[k]+1}wl+=(o0-o2)*.7;wr+=(o1-o3)*.7}
      let ol=(l+wl)*vol,or=(r+wr)*vol;x.dcL+=(ol-x.dcL)*.0006;ol-=x.dcL;x.dcR+=(or-x.dcR)*.0006;or-=x.dcR;
      if(!bare){ol=sat(ol*.85)*1.176;or=sat(or*.85)*1.176}
      L[i]=ol;R[i]=or;const ab=Math.max(ol<0?-ol:ol,or<0?-or:or,rIn<0?-rIn:rIn);if(ab>this.pk)this.pk=ab}}
}
return{create:(sr,mod)=>new Eng(sr,mod),P0,G0,DISC,BIP,SRC,DST,ASG,FXN,NSRC,NDST,NFX,NP,blankPat,spice,seg,ratio,NV,MAXS,NPAT,NSND,DIV};
}
