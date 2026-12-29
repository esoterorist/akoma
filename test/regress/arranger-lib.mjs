// helpers for the arranger repros
export const setup=async(r,secs,opt={})=>r.ev(([secs,opt])=>{const G=RACK_HOST._dbg();G.ensureCtx();const A=G.ensureArr();
  const mk=(id,pat)=>({id,name:id,col:0,pat});
  A.scenes=[mk('on',{dwennimmen:-2,audio1:-2}),mk('off',{})];
  A.secs=secs.map(([name,bars,sc])=>({id:name,name,bars,sc,fo:null}));A.clips=[];A.sel=0;A.tail=0;Object.assign(A,opt);return true},[secs,opt]);
export const wav=`(secs,sr=48000)=>{const n=Math.round(secs*sr),b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i*0.05)*8000,true);return new File([b],'t.wav',{type:'audio/wav'})}`;
