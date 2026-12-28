// A slow font or picture must delay a send, never lose it. A refresh must keep control.
import {rig,sleep} from './lib.mjs'
const port=+process.argv[2]||8861,r=await rig(port,{verifier:false});let bad=0
const ok=(n,v,x='')=>{console.log(v?'PASS':'FAIL',n,x);if(!v)bad++}
try{const s=await r.tab('/'),up=()=>s.until(`document.querySelectorAll('#results .item').length>3&&!document.getElementById('go').disabled`,12000)
 await up()
 await s.ev(`(()=>{const f=document.fonts.load.bind(document.fonts);document.fonts.load=async(...a)=>{await new Promise(r=>setTimeout(r,3500));return f(...a)}})()`)
 await s.ev(`document.getElementById('go').click()`)
 const sent=await s.until(`document.getElementById('sentRef').textContent.startsWith('John 3:16,')`,6000)
 ok('a send survives a font that takes 3.5 s',!!sent&&(await r.state()).slide?.key==='John 3:16',await s.ev(`[...document.querySelectorAll('[data-sonner-toast]')].map(x=>x.textContent).join('|')`))
 await s.ev(`document.getElementById('next').click();document.getElementById('go').click()`);await sleep(300);await s.ev(`document.getElementById('clear').click()`);await sleep(4500)
 ok('Clear still beats a send that is waiting for a font',!(await r.state()).slide)
 let kept=0;for(let i=0;i<8;i++){await s.ev(`location.reload()`);await sleep(700);if(await up())kept++}
 ok('a refresh keeps control',kept===8,kept+'/8')
}catch(e){ok('run',false,e.stack)}finally{await r.done()}
console.log(bad?bad+' FAILED slow':'ALL PASS slow');process.exit(bad?1:0)
