// Compares recognizer models on the same clips, one at a time, with the app's own settings.
// node tests/models.mjs label=model.bin[+prompt][+-ac,640] ... -- clipDir ...
import {readFileSync,writeFileSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {createServer} from 'node:net'
import {reader} from '../web/cite.js'
const R=new URL('../',import.meta.url).pathname,J=n=>JSON.parse(readFileSync(R+'web/'+n+'.json')),limits=J('verses'),read=reader(J('books'),b=>limits[b],{})
const cut=process.argv.indexOf('--'),models=process.argv.slice(2,cut).map(a=>a.split('=')),dirs=process.argv.slice(cut+1)
const PROMPT='A church sermon. Bible references such as John 3:16, 1 Corinthians 13:4, Psalms 119:105, Habakkuk 2:4.'
const clips=dirs.flatMap(d=>JSON.parse(readFileSync(d+'/clips.json')).map(c=>({...c,kind:c.kind||'clean',pcm:execFileSync('ffmpeg',['-v','error','-i',`${d}/${c.id}.wav`,'-ar','16000','-ac','1','-f','wav','-'],{maxBuffer:1e8})})))
const free=()=>new Promise(r=>{const s=createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p))})}),sleep=ms=>new Promise(r=>setTimeout(r,ms)),out={}
const mid=(a,q)=>[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*q))]
for(const [label,spec] of models){
 const [file,...more]=spec.split('+'),prompt=more.includes('prompt'),extra=more.filter(x=>x!=='prompt').flatMap(x=>x.split(',')),port=await free(),t0=Date.now()
 const p=spawn(R+'runtime/whisper-server',['-m',R+'runtime/'+file,'--host','127.0.0.1','--port',port,'-t','4','-nt','-sns','-nf','-l','en',...extra,...(prompt?['--prompt',PROMPT]:[])],{stdio:'ignore'})
 try{
  for(let i=0;;i++){try{if((await fetch(`http://127.0.0.1:${port}/health`)).status===200)break}catch{}if(i>300)throw Error('no start');await sleep(200)}
  const load=Date.now()-t0,rows=[]
  const ask=async c=>{const f=new FormData();f.append('response_format','json');f.append('temperature','0.0');f.append('temperature_inc','0.0');f.append('file',new Blob([c.pcm]),'a.wav');const t=performance.now(),x=await(await fetch(`http://127.0.0.1:${port}/inference`,{method:'POST',body:f})).json();return [x.text.trim(),performance.now()-t]}
  await ask(clips[0])
  const mb=()=>Math.round(+execFileSync('ps',['-o','rss=','-p',p.pid])/1024)
  for(const c of clips){const [text,ms]=await ask(c),keys=read(text).filter(x=>x.complete&&!x.invalid).map(x=>x.key);rows.push({id:c.id,kind:c.kind,want:c.want,text,ms,keys,right:c.want?keys.includes(c.want):!keys.length,wrong:keys.some(k=>k!==c.want)})}
  out[label]=rows;console.log(`\n${label}: load ${load} ms, memory ${mb()} MB, answer median ${Math.round(mid(rows.map(r=>r.ms),.5))} ms, p95 ${Math.round(mid(rows.map(r=>r.ms),.95))} ms`)
  for(const k of [...new Set(rows.map(r=>r.kind))]){const a=rows.filter(r=>r.kind===k),w=a.filter(r=>r.want),n=a.filter(r=>!r.want);console.log(`  ${k}: references right ${w.filter(r=>r.right).length}/${w.length}, a wrong reference ${w.filter(r=>r.wrong).length}; false references in ordinary speech ${n.filter(r=>!r.right).length}/${n.length}`)}
 }finally{p.kill();await sleep(500)}
}
const [a,b]=Object.values(out);if(b)for(const [i,r] of a.entries())if(r.right!==b[i].right||r.wrong!==b[i].wrong)console.log(r.kind,r.id,'want',r.want,'|',r.text,'|',b[i].text)
writeFileSync(dirs[0]+'/models.json',JSON.stringify(out))
