// HWN-MX export ignores the rack swing (WAV and MIDI)
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('hyewonhye');
await r.ev(()=>{const i=document.querySelector('#clk-swing')||[...document.querySelectorAll('input[type=range]')].find(x=>x.id==='clk-swing');if(i){i.value=66;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))}});
await sleep(500);
const o=await r.fr('hyewonhye').evaluate(async()=>{
  const p=pat();for(const t of p.tracks)for(const s of t.steps)s.on=false;for(const t of p.tracks)for(const s of t.steps)s.on=false;p.tracks[0].steps[1].on=true;p.swing=50;const bpm=S.bpm,d=60/bpm/4;
  const b=await renderPattern({pi:S.pi,loops:1,sr:48000,solo:null,tail:false,bpm});const x=b.getChannelData(0);let i=0;while(i<x.length&&Math.abs(x[i])<.01)i++;
  const m=midiFile(S.pi,1,bpm,null);let tick=null;{let o=14;while(o<m.length&&tick==null){const n=(m[o+4]<<24|m[o+5]<<16|m[o+6]<<8|m[o+7]),e=o+8+n;let q=o+8,t=0;while(q<e){let d=0,c;do{c=m[q++];d=d*128+(c&127)}while(c&128);t+=d;const st=m[q++];if(st===0xFF){q++;const l=m[q++];q+=l}else{if(st===0x99){tick=t;break}q+=2}}o=e}}
  return {sw:RACK.swing(),late:i/48000/d-1,midi:tick/24-1,tick,bpm}});
console.log(o);
ok(Math.abs(o.late-o.sw)<.08,'export audio: second 16th is '+o.late.toFixed(2)+' of a step late, live '+o.sw.toFixed(2));
await closeAll();
