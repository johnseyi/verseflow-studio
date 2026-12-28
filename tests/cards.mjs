// Heard cards must fit at the shortest supported window, for every status message and the longest names.
// node tests/cards.mjs port [screenshot.png]
import {rig,fakeInput,sleep} from './lib.mjs'
const r=await rig(+process.argv[2]||8797,{verifier:false});let bad=0,n=0
try{
 const s=await r.tab('/',fakeInput);await s.until(`!document.getElementById('go').disabled`,12000)
 await s.ev(`(async()=>{window.D=(await import('/studio.js')).debug;window.W=(await import('/desk.js')).WHY;D.desk.tick=()=>{}})()`)
 for(const [w,h] of [[1280,680],[1100,700],[1280,800]]){await s.resize(w,h)
  for(const [a,ae,b] of [['Romans 8:28',0,'Philippians 4:13'],['1 Thessalonians 5:16',18,'Song of Solomon 8:6'],['2 Thessalonians 2:16',17,'2 Thessalonians 3:16']])for(const why of await s.ev('Object.keys(W)')){n++
   const x=await s.ev(`(async()=>{const K=k=>{const m=k.match(/^(.*) (\\d+):(\\d+)$/);return {book:m[1],chapter:+m[2],verse:+m[3]}};
    D.desk.why=()=>${JSON.stringify(why)};D.desk.pinned={id:'a'+Math.random(),key:${JSON.stringify(a)},end:${ae||'undefined'},keys:[${JSON.stringify(a)}],...K(${JSON.stringify(a)})};D.desk.next={id:'b'+Math.random(),key:${JSON.stringify(b)},keys:[${JSON.stringify(b)}],...K(${JSON.stringify(b)})};D.desk.change();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const p=document.querySelector('.b').getBoundingClientRect(),c=[...document.querySelectorAll('.cand')],e=c.flatMap(q=>[...q.querySelectorAll('*')]).map(q=>q.getBoundingClientRect());
    return {cards:c.length,down:Math.round(Math.max(...e.map(q=>q.bottom))-p.bottom),right:Math.round(Math.max(...e.map(q=>q.right))-(p.right-8))}})()`)
   if(x.cards!==2||x.down>0||x.right>0){bad++;console.log('  ',w+'x'+h,a,'/',b,why,JSON.stringify(x))}}
  if(w===1280&&h===680&&process.argv[3])await s.shot(process.argv[3])}
}catch(e){bad++;console.log(e.stack)}finally{await r.done()}
console.log(bad?`FAIL heard cards: ${bad} of ${n} do not fit`:`PASS heard cards fit in all ${n} cases`);process.exit(bad?1:0)
