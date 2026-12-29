// HYE-MX song export: after a row with an odd number of 16ths the rack swing lands on the other 16ths than live
import {rack,ok,closeAll,NEW,sleep} from './lib.mjs';
const r=await rack(NEW);await r.add('hyewonhye');
await r.ev(()=>{const i=document.querySelector('#clk-swing')||[...document.querySelectorAll('input[type=range]')].find(x=>x.id==='clk-swing');i.value=66;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))});
await sleep(400);const f=r.fr('hyewonhye');
await f.evaluate(()=>{const mk=(i,len,k)=>{const p=pat(i);p.len=len;p.beat=0;p.swing=50;p.fx.forEach(x=>x.mix=0);for(const t of p.tracks){t.len=0;for(const s of t.steps){s.on=false;s.prob=100;s.cond=0;s.roll=1;s.locks=null}}p.tracks[0].steps[k].on=true};
  mk(0,15,0);mk(1,16,0);S.pi=0;S.song=[{p:0,r:1},{p:1,r:1}];S.songMode=true});
await r.tap(['hyewonhye']);await r.ev(()=>RACK_HOST._dbg().play());await sleep(5000);
const live=(await r.ons('hyewonhye',.05,.5))[1];
const file=await f.evaluate(async()=>{const bpm=S.bpm,b=await renderSong({list:S.song,sr:48000,solo:null,tail:false,bpmFor:()=>bpm}),x=b.getChannelData(0);let i=Math.round(10*15/bpm*48000);while(i<x.length&&Math.abs(x[i])<.05)i++;return i/48000/(15/bpm)});
console.log('row 2 downbeat: live',live,'file',file.toFixed(2),'(16ths)');
ok(Math.abs(live-file)<.15,'row 2 starts where it is heard');
const tick=await f.evaluate(()=>{const m=midiFile(0,1,S.bpm,S.song);let o=14;const out=[];while(o<m.length){const n=(m[o+4]<<24|m[o+5]<<16|m[o+6]<<8|m[o+7]),e=o+8+n;let q=o+8,t=0;while(q<e){let d=0,c;do{c=m[q++];d=d*128+(c&127)}while(c&128);t+=d;const st=m[q++];if(st===0xFF){q++;const l=m[q++];q+=l}else{if(st===0x99)out.push(t);q+=2}}o=e}return out});
ok(Math.abs(tick[1]/24-live)<.15,'MIDI row 2 at '+(tick[1]/24).toFixed(2)+', live '+live);
await closeAll();
