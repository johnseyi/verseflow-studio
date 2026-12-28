// Server protocol checks on a private port. node tests/server.mjs [port]
import {spawn,spawnSync} from 'node:child_process'
import {mkdtempSync,existsSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const port=+(process.argv[2]||8751);if(port===8731)throw Error('Refusing the production port.')
const pl=new URL('../server.pl',import.meta.url).pathname,B='http://127.0.0.1:'+port,data=mkdtempSync(tmpdir()+'/vf-')
assert.notEqual(spawnSync('perl',[pl,'--port','8731'],{timeout:3000}).status,0,'port 8731 needs --service')
const s=spawn('perl',[pl,'--port',port,'--no-verifier'],{stdio:'ignore',env:{...process.env,VERSEFLOW_DATA:data}})
const wait=ms=>new Promise(r=>setTimeout(r,ms)),get=async p=>(await fetch(B+p)).json()
const post=async(p,d,h={})=>{const r=await fetch(B+p,{method:'POST',headers:{Origin:B,'Content-Type':'application/json',...h},body:typeof d==='string'||d instanceof Uint8Array?d:JSON.stringify(d)});return {code:r.status,...await r.json().catch(()=>({}))}}
const raw=(h,p='/state')=>spawnSync('curl',['-s','-o','/dev/null','-w','%{http_code}',...h.flatMap(x=>['-H',x]),B+p]).stdout.toString()
const slide=(k,t='Text é')=>({key:k,ref:k,text:t,version:'KJV',theme:'navy',px:80,page:1,pages:1})
try{
 for(let i=0;i<40;i++)try{await get('/health');break}catch{await wait(100)}
 assert.equal((await get('/health')).instance,'rehearsal')
 assert.equal(raw(['Host: evil.test']),'400');assert.equal(raw(['Host: 127.0.0.1:8731']),'400');assert.equal(raw(['Sec-Fetch-Site: cross-site']),'400')
 assert.equal(raw([],'/../server.pl'),'404');assert.equal(raw([],'/verses.json'),'200')
 assert.equal((await post('/clear',{},{Origin:'http://127.0.0.1:8731'})).code,400);assert.equal((await post('/clear','{}',{'Content-Type':'text/plain'})).code,400)
 let a=await post('/studio',{controller:'a',claim:true});assert.equal(a.controller.id,'a')
 assert.equal((await post('/studio',{controller:'b',claim:true})).controller.id,'a','second tab does not steal control')
 assert.equal((await post('/send',{controller:'b',epoch:a.epoch,slide:slide('John 3:16')})).code,409)
 let r=await post('/send',{controller:'a',epoch:a.epoch,id:'1',slide:slide('John 3:16'),reason:'manual'});assert.ok(r.ok);assert.equal(r.slide.text,'Text é');const rev=r.rev
 r=await post('/send',{controller:'a',epoch:a.epoch,id:'2',slide:slide('John 3:16')});assert.ok(r.unchanged);assert.equal(r.rev,rev,'identical repeat makes no new revision')
 const tag=(await get('/state')).tag,t0=Date.now(),park=get('/state?since='+tag);await wait(150)
 r=await post('/send',{controller:'a',epoch:a.epoch,id:'3',slide:slide('Romans 8:28')});assert.equal((await park).slide.key,'Romans 8:28');assert.ok(Date.now()-t0<600,'push is immediate')
 assert.equal(r.previous.key,'John 3:16')
 const old=r.epoch;r=await post('/clear',{});assert.equal(r.slide,null);assert.equal(r.previous.key,'Romans 8:28')
 r=await post('/send',{controller:'a',epoch:old,id:'4',slide:slide('John 1:1')});assert.equal(r.code,409);assert.equal(r.error,'stale');assert.equal((await get('/state')).slide,null,'late send after clear is refused')
 assert.equal((await post('/send',{controller:'a',epoch:r.epoch,slide:{text:'x'}})).code,400)
 assert.equal((await get('/monitor')).viewers.length,0,'reading /state is not a viewer')
 await post('/output',{id:'o1',role:'obs',rev:r.rev,boot:r.boot,visible:true});let m=await get('/monitor');assert.equal(m.viewers[0].role,'obs');assert.equal(m.viewers[0].current,true)
 await post('/output',{id:'o1',role:'obs',rev:0,boot:r.boot,visible:true});assert.equal((await get('/monitor')).viewers[0].current,false,'stale rendering is reported')
 await post('/output',{id:'o1',gone:true});assert.equal((await get('/monitor')).viewers.length,0)
 assert.equal((await post('/studio',{controller:'b',takeover:true})).controller.id,'b');assert.equal((await post('/send',{controller:'a',epoch:m.epoch,slide:slide('John 1:1')})).code,409)
 const jpg=new Uint8Array([255,216,255,224,1,2,3,255,217]);assert.equal((await post('/background',jpg,{'Content-Type':'image/jpeg','X-Controller':'a'})).code,409)
 r=await post('/background',jpg,{'Content-Type':'image/jpeg','X-Controller':'b'});assert.ok(r.ok);assert.equal(raw([],'/bg-'+r.bg+'.jpg'),'200');assert.equal((await post('/background',new Uint8Array(50),{'Content-Type':'image/jpeg','X-Controller':'b'})).code,400)
 assert.equal((await post('/verify',new Uint8Array(32000),{'Content-Type':'audio/pcm'})).code,503,'no helper means manual use continues')
 const many=await Promise.all(Array.from({length:40},()=>fetch(B+'/KJV.json').then(r=>r.arrayBuffer()).then(b=>b.byteLength)));assert.equal(new Set(many).size,1)
 const busy=spawnSync('perl',[pl,'--port',port,'--no-verifier'],{timeout:3000});assert.notEqual(busy.status,0,'second copy cannot share the port')
 assert.deepEqual(readdirSync(data).filter(f=>f!=='record').length,1)
 // The log holds only what was sent, and only a studio in control may start the Luganda recognizer.
 {const log=await (await fetch(B+'/record')).json();assert.equal(log.days.length,1);assert.ok(log.rows.length>0&&log.rows.every(x=>x.ref&&x.at&&!('text' in x)));assert.equal((await post('/luganda',JSON.stringify({controller:'stranger',on:true}),{'Content-Type':'application/json'})).code,409);assert.ok(['off','missing'].includes((await (await fetch(B+'/monitor')).json()).luganda))}
 console.log('ALL PASS server protocol')
}catch(e){console.log('FAIL',e.message);process.exitCode=1}
finally{s.kill()}
