// A busy Mac must not end listening. node tests/behind.mjs port
import {rig,fakeInput,sleep} from './lib.mjs'
const r=await rig(+process.argv[2]||8863,{verifier:false});let bad=0
const ok=(n,v,x='')=>{console.log(v?'PASS':'FAIL',n,x);if(!v)bad++}
try{const s=await r.tab('/',fakeInput),label=()=>s.ev(`document.getElementById('listen').textContent`)
 await s.until(`document.querySelectorAll('#results .item').length>3`,12000)
 await s.ev(`(async()=>{window.D=(await import('/studio.js')).debug;document.getElementById('listen').click()})()`)
 ok('starts',await s.until(`document.getElementById('listen').textContent==='Stop'`,50000))
 let kept=0;for(let i=0;i<3;i++){await s.ev(`window.old=D.audio.rec;D.audio.pending=60`);if(await s.until(`D.audio.rec&&D.audio.rec!==old&&D.audio.pending<40`,2000)&&await label()==='Stop')kept++}
 ok('recovers by itself',kept===3,kept+'/3')
 await s.ev(`D.audio.pending=60`);ok('a fourth time in a minute stops and says so',await s.until(`document.getElementById('listen').textContent==='Start listening'&&/fell behind/.test(document.getElementById('heard').textContent)`,2500))
}catch(e){ok('run',false,e.stack)}finally{await r.done()}
console.log(bad?bad+' FAILED behind':'ALL PASS behind');process.exit(bad?1:0)
