// The green fallback switch must follow every click, even while an older status reply is still arriving.
// node tests/toggle.mjs port
import {rig,sleep} from './lib.mjs'
const r=await rig(+process.argv[2]||8795,{verifier:false});let bad=0,n=0
try{
 const s=await r.tab('/');await s.until(`!document.getElementById('go').disabled`,12000)
 // Delay replies by a random amount, so status updates and switch replies cross each other.
 await s.ev(`(()=>{const f=window.fetch;window.fetch=async(u,o)=>{const x=await f(u,o);if(/studio|config/.test(u))await new Promise(r=>setTimeout(r,Math.random()*250));return x}})()`)
 let want=false
 for(;n<90;n++){want=!want;await s.ev(`document.getElementById('key').click()`);await sleep(Math.random()*260);const shown=await s.ev(`document.getElementById('key').checked`);if(shown!==want){bad++;want=shown}}
 await sleep(1500);if((await r.state()).key!==want||await s.ev(`document.getElementById('key').checked`)!==want){bad++;console.log('did not settle')}
}catch(e){bad++;console.log(e.stack)}finally{await r.done()}
console.log(bad?`FAIL green switch: ${bad} of ${n} clicks lost`:`PASS green switch follows all ${n} clicks`);process.exit(bad?1:0)
