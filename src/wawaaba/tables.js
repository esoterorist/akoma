/* WAW-64 tables: every factory table is a function that fills partials. One frame = Float32Array(2048): cos and sin of partials 0..1023.
   Seeds are fixed, so everybody hears the same table. Nothing here comes from another product. */
function WAW_TABLES(){
'use strict';
const TAU=2*Math.PI,H=1024;
/* forward and inverse FFT, for tables that are drawn as a wave first and for checking peaks */
const CC={};function tw(n){return CC[n]||(CC[n]={c:Float64Array.from({length:n/2},(_,i)=>Math.cos(TAU*i/n)),s:Float64Array.from({length:n/2},(_,i)=>Math.sin(TAU*i/n))})}
function fft(re,im,sg){const n=re.length,{c,s}=tw(n);for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let l=2;l<=n;l<<=1){const h=l>>1,st=n/l;for(let i=0;i<n;i+=l)for(let k=0;k<h;k++){const a=i+k,b=a+h,wr=c[k*st],wi=sg*s[k*st],x=re[b]*wr-im[b]*wi,y=re[b]*wi+im[b]*wr;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}}
/* one cycle of samples -> partials */
function analyse(x){const n=x.length,re=Float64Array.from(x),im=new Float64Array(n),f=new Float32Array(2*H);fft(re,im,-1);for(let k=1;k<Math.min(H,n/2);k++){f[2*k]=2*re[k]/n;f[2*k+1]=-2*im[k]/n}return f}
function wave(f,n){const re=new Float64Array(n),im=new Float64Array(n);for(let k=1;k<Math.min(H,n/2);k++){re[k]=f[2*k]/2;im[k]=-f[2*k+1]/2;re[n-k]=re[k];im[n-k]=-im[k]}fft(re,im,1);return re}
const draw=(fn,N)=>{N=N||4096;const x=new Float64Array(N);for(let i=0;i<N;i++)x[i]=fn(i/N);return analyse(x)};
const rng=s=>()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
const part=fn=>{const f=new Float32Array(2*H);for(let k=1;k<H;k++){const v=fn(k);if(typeof v==='number')f[2*k+1]=v;else if(v){f[2*k]=v[0];f[2*k+1]=v[1]}}return f};
const PH=(()=>{const r=rng(4242),a=[];for(let k=0;k<H;k++){const p=TAU*r();a.push([Math.cos(p),Math.sin(p)])}return a})();   // one fixed phase per partial, the same in every frame
const ph=(k,m)=>k<2?m:[m*PH[k][0],m*PH[k][1]];
const lerp=(a,b,x)=>a+(b-a)*x,cl=(v,a,b)=>v<a?a:v>b?b:v,gs=(x,c,w)=>Math.exp(-(((x-c)/w)**2)),l2=Math.log2;
const saw=k=>1/k,sqr=k=>k&1?1/k:0,tri=k=>k&1?((k>>1)&1?-1:1)/(k*k):0;
const fold=p=>p-Math.floor(p);
/* slow seeded curves: value of walk j at t (0..1), smooth between a few random points */
function walks(seed,n,pts){const r=rng(seed),A=Array.from({length:n},()=>Array.from({length:pts+1},()=>r()*2-1));return(j,t)=>{const x=t*pts,i=Math.min(pts-1,x|0),u=x-i,s=u*u*(3-2*u);return lerp(A[j][i],A[j][i+1],s)}}
const VOW=[[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];   // A E I O U
const vowel=(t,l)=>{const x=t*(l.length-1),i=Math.min(l.length-2,x|0),u=x-i;return[0,1,2].map(m=>Math.exp(lerp(Math.log(VOW[l[i]][m]),Math.log(VOW[l[i+1]][m]),u)))};
const formant=(hz,F,w,g)=>{let s=0;for(let m=0;m<F.length;m++)s+=g[m]*gs(l2(hz),l2(F[m]),w);return s};
let RW=null,GW=null,SW=null,HW=null;
const chord=(ns)=>(t)=>part(k=>{let s=0;for(const[n,g]of ns(t))if(k%n===0){const h=k/n,br=2-1.3*t,ev=h&1?1:cl(1.3-t*1.1,.12,1);s+=g*ev/Math.pow(h,br)}return s});
const T={
  basic:['Basic','Plain',61,1,t=>{const x=t*3;return part(k=>x<1?lerp(k===1?1:0,tri(k)*1.05,x):x<2?lerp(tri(k)*1.05,saw(k)*.75,x-1):lerp(saw(k)*.75,sqr(k),x-2))},'sine, triangle, saw, square'],
  pulse:['Pulse','Plain',48,1,t=>{const d=.5*Math.pow(.06,t);return part(k=>[2/(Math.PI*k)*Math.sin(Math.PI*k*d),0])},'50% down to 3%'],
  drawbar:['Drawbar','Plain',45,1,t=>{const P=[1,2,3,4,6,8,10,12,16],x=t*(P.length-1);return part(k=>{let s=0;P.forEach((n,i)=>{if(k%n===0){const h=k/n;if(h<4)s+=cl(x-i+1,0,1)*(i?.8:1)*(h>1?.08/h:1)}});return(k>>1)&1?-s:s})},'organ partials, one by one'],
  oddeven:['Odd-Even','Plain',40,1,t=>part(k=>(k&1?1:t*t*1.1)/Math.pow(k,1.7-.75*t)),'hollow to full'],
  reese:['Reese','Analog',64,1,t=>{const f=.006+.244*t;return part(k=>2*Math.cos(Math.PI*k*f)/k)},'two saws sliding apart'],
  hoover:['Hoover','Analog',48,.5,t=>{const d=.5-.44*t;return part(k=>{if(k&1)return(.25+.75*t)/Math.pow(k,1.6-.7*t);const h=k/2;return .6*(1-.7*t)/h+(.6+.6*t)*Math.sin(TAU*h*d)/(Math.PI*h)*1.1+(h&1?0:.1/h)})},'saw, pulse and a sub-octave'],
  squelch:['Squelch','Analog',64,1,t=>{const c=1.3*Math.pow(170,t),q=lerp(1.2,.16,Math.min(1,t*3+.25));return part(k=>{const w=k/c,g=1/Math.sqrt((1-w*w)**2+(q*w)**2);return Math.min(g,1/q)/k/(1+(w>1?(w-1)*.5:0))})},'a saw through a singing filter'],
  strings:['Strings','Analog',48,1,t=>{SW=SW||walks(911,96,5);return part(k=>{const g=1+.75*SW(k%96,t),hz=k*130,b=1+1.1*gs(l2(hz),l2(600),.5)+.7*gs(l2(hz),l2(2600),.7);return ph(k,g*b/Math.pow(k,1.55-.6*t))})},'ensemble spectra, dark to bright'],
  sync:['Sync','Digital',64,1,t=>{const r=1+7*t;return draw(p=>{const q=fold(p*r);return(1-2*q)*(1-.25*p)})},'hard sync, ratio 1 to 8'],
  fmsoft:['FM Soft','Digital',64,1,t=>{const I=7*t*t+.3*t;return draw(p=>Math.sin(TAU*p+I*Math.sin(TAU*p)))},'1:1, index rising'],
  fmwood:['FM Wood','Digital',64,1,t=>{const I=5.5*Math.pow(t,1.6);return draw(p=>Math.sin(TAU*p+I*Math.sin(2*TAU*p)))},'1:2, reedy and hollow'],
  fmmetal:['FM Metal','Digital',64,1,t=>{const I=5*Math.pow(t,1.5);return draw(p=>Math.sin(TAU*p+I*Math.sin(7*TAU*p)))},'1:7, clang'],
  folded:['Folded','Digital',64,1,t=>{const g=1+13*t*t+3*t;return draw(p=>Math.sin(g*Math.sin(TAU*p)+.5*t))},'a sine folded over and over'],
  chip:['Chip','Digital',16,1,(t,i)=>{const n=Math.round(t*15);return draw(p=>{if(n<8){const N=n+2,u=(Math.floor(p*N)+.5)/N;return 1-2*u}const x=(2/Math.PI)*Math.asin(Math.sin(TAU*p))*(1+(n-8)*.42)+1,w=x-4*Math.floor(x/4),y=w>2?4-w:w;return Math.floor(y*7.99)/8-1})},'stepped waves, then folded steps'],
  bits:['Bits','Digital',32,1,t=>{const L=Math.pow(2,4.6-4.1*t);return draw(p=>{const x=.72*Math.sin(TAU*p)+.36*Math.sin(2*TAU*p)+.18*Math.sin(5*TAU*p);return Math.round(x*L+.25*t)/L})},'bit depth falling'],
  vowels:['Vowels','Voice',49,1,t=>{const F=vowel(t,[0,1,2,3,4]);return part(k=>ph(k,(.03+formant(k*130,F,.28,[1,.75,.5]))*(1.2/Math.pow(k,.45))))},'A E I O U'],
  throat:['Throat','Voice',64,1,t=>{const a=Math.sin(TAU*t*1.5),F=[260*Math.pow(3.6,t),900*Math.pow(2.6,.5+.5*a),2300*Math.pow(1.7,1-t)];return part(k=>(.012+formant(k*70,F,.13,[1,.9,.55]))*(1.3/Math.pow(k,.3))*(k&1?1:.8))},'narrow formants crossing'],
  choir:['Choir','Voice',48,1,t=>{const F=vowel(t,[4,3,0,1]);return part(k=>ph(k,(.02+formant(k*165,F,.5,[1,.45,.22]))/Math.pow(k,.75)))},'softer, wider, oo to eh'],
  rust:['Rust','Raw',64,1,t=>{RW=RW||walks(1312,H,7);return part(k=>ph(k,Math.exp(1.9*RW(k,t))/Math.pow(k,1.25-.5*t)))},'partials on a random walk'],
  ghost:['Ghost','Raw',48,1,t=>{const P=[5,8,9,14,19,23,31,38,47,61,76];GW=GW||walks(77,P.length,6);return part(k=>{if(k===1)return .55;if(k===2)return .12;const i=P.indexOf(k);return i<0?0:ph(k,.42*Math.max(0,.25+GW(i,t))/Math.pow(i+1,.35))})},'thin high partials, coming and going'],
  hum:['Hum','Raw',48,1,t=>{HW=HW||walks(50,H,5);return part(k=>{const b=[0,1,.8,.55,.2,.35,.1,.22][k]||0;return ph(k,b*(1+.4*HW(k,t))+(k>7?t*t*1.3*Math.max(0,.3+HW(k,t))/Math.pow(k,.85):0))})},'mains hum, then grit'],
  bell:['Bell','Raw',40,1,t=>{const P=[1,3,7,11,17,23,31,43,59,73,97];return part(k=>{const i=P.indexOf(k);return i<0?0:(i?.75:1)*Math.exp(-i*lerp(1.5,.12,Math.pow(t,.7)))*(1-(i<2?.35*t:0))*(i&1?-1:1)})},'partials 1 3 7 11 17 and up'],
  dubminor:['Dub Minor','Chord',48,.1,chord(t=>[[10,1],[12,.85],[15,.85],[20,.5*cl(t*2-.6,0,1)]]),'a minor triad in one cycle'],
  dubsus:['Dub Sus','Chord',48,1/6,chord(t=>[[6,1],[8,.85],[9,.8],[12,.5*cl(t*2-.6,0,1)]]),'a suspended chord in one cycle'],
};
const IDS=Object.keys(T);
/* no DC, one loudness (rms .3), peaks held under 1.25 */
function level(f,n){let p=0;for(let k=2;k<2*H;k++)p+=f[k]*f[k];p=Math.sqrt(p/2);if(!(p>1e-9))return f;let g=.3/p;const w=wave(f,n||2048);let m=0;for(const v of w)m=Math.max(m,Math.abs(v));if(m*g>1.25)g=1.25/m;for(let k=0;k<2*H;k++)f[k]*=g;f[0]=f[1]=0;return f}
const frame=(id,t)=>level(T[id][4](t),1024);
function make(id){const d=T[id],F=d[2],pr=new Float32Array(F*2*H);for(let i=0;i<F;i++)pr.set(level(d[4](i/(F-1),i)),i*2*H);return{id,F,ratio:d[3],pr}}
/* ---------- your own tables ---------- */
/* a WAV file as one channel of floats; clm = the frame size some wavetable files name in a 'clm ' chunk ("<!>2048 ...") */
function readWav(buf){const v=new DataView(buf),tag=o=>String.fromCharCode(v.getUint8(o),v.getUint8(o+1),v.getUint8(o+2),v.getUint8(o+3));
  if(buf.byteLength<44||tag(0)!=='RIFF'||tag(8)!=='WAVE')throw Error('That is not a WAV file.');let o=12,fmt=null,data=null,clm=0;
  while(o+8<=buf.byteLength){const t=tag(o),n=v.getUint32(o+4,true),b=o+8,e=Math.min(n,buf.byteLength-b);if(t==='fmt '&&e>=16)fmt={f:v.getUint16(b,true),ch:v.getUint16(b+2,true),sr:v.getUint32(b+4,true),bits:v.getUint16(b+14,true),sub:e>=26?v.getUint16(b+24,true):0};
    else if(t==='data')data={b,n:e};else if(t==='clm '){let s='';for(let i=0;i<Math.min(e,64);i++)s+=String.fromCharCode(v.getUint8(b+i));const m=/<!>\s*(\d+)/.exec(s);if(m)clm=+m[1]}o=b+n+(n&1)}
  if(!fmt||!data||!fmt.ch||!fmt.sr)throw Error('That WAV file is damaged.');const F=fmt.f===0xfffe?fmt.sub:fmt.f,by=fmt.bits>>3;if(!(F===3&&(by===4||by===8)||F===1&&by>=1&&by<=4))throw Error('That kind of WAV is not supported. Save it as 16 or 24-bit.');
  const n=Math.floor(data.n/(by*fmt.ch));if(n/fmt.sr>30)throw Error('That file is longer than 30 seconds.');if(n<64)throw Error('That file is too short.');const x=new Float32Array(n);
  for(let i=0;i<n;i++){let s=0;for(let c=0;c<fmt.ch;c++){const p=data.b+(i*fmt.ch+c)*by;s+=F===3?(by===4?v.getFloat32(p,true):v.getFloat64(p,true)):by===1?(v.getUint8(p)-128)/128:by===2?v.getInt16(p,true)/32768:by===3?((v.getUint8(p)|v.getUint8(p+1)<<8|v.getInt8(p+2)<<16)/8388608):v.getInt32(p,true)/2147483648}s/=fmt.ch;x[i]=isFinite(s)?s:0}
  let m=0;for(const s of x)m=Math.max(m,Math.abs(s));if(m<1e-4)throw Error('That file is silent.');return{x,sr:fmt.sr,clm:clm>=64&&clm<=8192&&(clm&(clm-1))===0&&n>=clm?clm:0}}
/* whole cycles of a pitched recording, each stretched to 2048 samples */
function cycles(x,sr){const out=[],N=x.length;let last=0;const at=p=>{const i=Math.floor(p),u=p-i,a=x[i-1]||0,b=x[i]||0,c=x[i+1]||0,d=x[i+2]||0;return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))};
  const per=p=>{/* average difference, 40 to 1200 Hz, first deep dip */const lo=Math.floor(sr/1200),hi=Math.min(Math.floor(sr/40),(N-p)>>1);if(hi<=lo+2)return 0;const W=Math.min(hi,2048),d=new Float32Array(hi+2);let run=0,best=0,bv=1e9;
    for(let l=1;l<=hi;l++){let s=0;for(let i=0;i<W;i+=2){const e=x[p+i]-(x[p+i+l]||0);s+=e*e}run+=s;d[l]=run>0?s*l/run:1}
    for(let l=lo;l<hi;l++){if(d[l]<.15){while(l+1<hi&&d[l+1]<d[l])l++;best=l;bv=d[l];break}if(d[l]<bv){bv=d[l];best=l}}if(bv>.5)return 0;const a=d[best-1],b=d[best],c=d[best+1],q=a-2*b+c;return best+(q>0?.5*(a-c)/q:0)};
  for(let k=0,step=Math.max(1,Math.floor(N/96));k<96;k++){let p=k*step;if(p<last)continue;const T_=per(p);if(!T_)continue;let z=p;while(z<p+T_&&!(x[z]<=0&&x[z+1]>0))z++;if(z+T_>=N)break;let e=0;for(let i=0;i<T_;i++)e+=x[(z+i)|0]**2;if(e/T_<1e-7)continue;const f0=z+(x[z+1]-x[z]>1e-9?-x[z]/(x[z+1]-x[z]):0),o=new Float32Array(2048);for(let i=0;i<2048;i++)o[i]=at(f0+T_*i/2048);
    /* the ends meet: spread the difference over the cycle */const g=at(f0+T_)-o[0];for(let i=0;i<2048;i++)o[i]-=g*i/2048;out.push(o);last=z+T_}
  return out}
/* how: 2048 / any frame size, or 'pitch'. raw keeps phases and levels as they are in the file */
function fromAudio(x,sr,how,raw){let L=[];if(how==='pitch'){L=cycles(x,sr);if(L.length<2)throw Error('No steady pitch was found. Try Slice.')}else{const n=how|0;for(let i=0;i+n<=x.length;i+=n)L.push(x.subarray(i,i+n));if(!L.length)throw Error('That file is shorter than one frame.')}
  if(L.length>64)L=Array.from({length:64},(_,i)=>L[Math.round(i*(L.length-1)/63)]);let fs=L.map(s=>{const n=s.length;if((n&(n-1))===0)return analyse(s);const o=new Float32Array(2048);for(let i=0;i<2048;i++){const p=i*n/2048,j=p|0,u=p-j;o[i]=s[j]*(1-u)+(s[(j+1)%n])*u}return analyse(o)});
  if(!raw){fs=fs.filter(f=>{let p=0;for(const v of f)p+=v*v;return p>1e-7});if(!fs.length)throw Error('That file is silent.');
    /* turn every cycle so its strongest low partial starts at zero: neighbours then add up instead of cancelling */let bk=1,bm=0;for(let k=1;k<=8;k++){let m=0;for(const f of fs)m+=Math.hypot(f[2*k],f[2*k+1]);if(m>bm*1.6){bm=m;bk=k}}
    let prev=null;fs=fs.map(f=>{const base=Math.atan2(f[2*bk],f[2*bk+1]);let best=null,bs=-1e9;for(let r=0;r<bk;r++){const sh=(base+TAU*r)/bk,o=new Float32Array(2*H);let s=0;for(let k=1;k<H;k++){const c=Math.cos(k*sh),q=Math.sin(k*sh);o[2*k]=f[2*k]*c-f[2*k+1]*q;o[2*k+1]=f[2*k]*q+f[2*k+1]*c;if(prev&&k<64)s+=o[2*k]*prev[2*k]+o[2*k+1]*prev[2*k+1]}if(s>bs){bs=s;best=o}}prev=best;return level(best)})}
  else{let m=0;for(const f of fs)for(const v of wave(f,2048))m=Math.max(m,Math.abs(v));const g=m>1.25||m<.05?.9/m:1;for(const f of fs){for(let k=0;k<2*H;k++)f[k]*=g;f[0]=f[1]=0}}
  if(fs.length<2)fs.push(fs[0]);const pr=new Float32Array(fs.length*2*H);fs.forEach((f,i)=>pr.set(f,i*2*H));return{F:fs.length,ratio:1,pr}}
function hash(a){let h=2166136261,g=5381;const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);for(let i=0;i<u.length;i++){h=Math.imul(h^u[i],16777619);g=(Math.imul(g,33)+u[i])|0}return(h>>>0).toString(36)+(g>>>0).toString(36)}
return{T,IDS,make,frame,wave,analyse,readWav,fromAudio,hash,H};
}
