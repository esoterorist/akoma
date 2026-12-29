// Writing one lane of a node with a knob leaves that node's other lanes playing (EQ bands, Distortion)
import {rack,ok,closeAll,sleep,NEW} from './lib.mjs';
const r=await rack(NEW);await r.add('akoben');
await r.ev(()=>{const G=RACK_HOST._dbg();G.addNode('eq1');G.addNode('dst1');G.connect('akoben','eq1');G.ensureArr();const a=G.st.arr,L={'eq:eq1:g0':[[0,0],[64,1]],'eq:eq1:g3':[[0,.2],[64,.2]],'ds:dst1:mix':[[0,0],[64,1]],'ds:dst1:drv':[[0,.1],[64,.1]]};
  a.lanes=Object.keys(L).map(k=>({k}));for(const s of a.secs)s.au=JSON.parse(JSON.stringify(L));G.setSong(true);G.play();G.AU.rec=true});
await sleep(2500);
const o=await r.ev(async()=>{const G=RACK_HOST._dbg(),w=ms=>new Promise(r=>setTimeout(r,ms)),A=G.AU,sample=()=>({g0:A.val['eq:eq1:g0'],mix:A.val['ds:dst1:mix']}),out=[];
  const put=(k,v)=>{const i=G.auTouch;i(k,v)};
  for(let n=0;n<8;n++){G.st.eq.eq1.b[3].g=5+n*.1;put('eq:eq1:g3',5+n*.1);G.st.dst.dst1.drv=.8;put('ds:dst1:drv',.8);await w(250);out.push(Object.assign(sample(),{own:A.val['eq:eq1:g3'],act:A.act.has('eq:eq1')}))}
  await w(1600);return{out,after:{own:A.val['eq:eq1:g3'],touch:Object.keys(A.touch).length},pts:G.st.arr.secs[0].au['eq:eq1:g3'].length}});
const g=o.out.map(x=>x.g0),m=o.out.map(x=>x.mix);
ok(o.out.every(x=>x.act)&&g[7]>g[1]&&m[7]>m[1],'the other lanes keep moving while one is written: EQ gain '+g[1]+' -> '+g[7]+', Dry/Wet '+m[1]+' -> '+m[7]);
ok(o.out.every(x=>x.own==null),'the knob being moved is what is heard, not its old lane');
ok(o.after.own!=null&&!o.after.touch&&o.pts>2,'let go: the written lane plays again '+JSON.stringify(o.after)+', '+o.pts+' points');
await closeAll();
