import {browser,ok,closeAll,sleep,NEW} from './lib.mjs';
// HWD-01: a Swing drag that ends where it began leaves the gesture open: the next move gets no Undo step
const p=await (await browser()).newPage({viewport:{width:1400,height:900}});await p.goto('http://127.0.0.1:'+NEW+'/dev/hwemudua.html');await sleep(1500);
const sl=p.locator('#fSw input');await sl.scrollIntoViewIfNeeded();const b=await sl.boundingBox();const y=b.y+b.height/2;
await sl.evaluate(i=>{window.__c=0;i.addEventListener('change',()=>__c++)});
const n=()=>p.evaluate(()=>[U.sqU.length,__c,document.querySelector('#fSw input').value,document.querySelector('#fSw input')._g]);
await p.mouse.move(b.x+3,y);await p.mouse.down();await p.mouse.move(b.x+120,y,{steps:5});await p.mouse.move(b.x-20,y,{steps:5});await p.mouse.up();console.log('there and back',await n());
await p.mouse.move(b.x+3,y);await p.mouse.down();await p.mouse.move(b.x+150,y,{steps:5});await p.mouse.up();const x=await n();console.log('next move',x);ok(x[0]===2,'the second Swing move gets its own Undo step ('+x[0]+' entries)');
await closeAll();
