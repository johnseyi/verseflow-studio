// Speech evaluation, armed. node tests/voice.mjs clipDir port shard/of [model]
import {readFileSync,writeFileSync,rmSync,readdirSync} from 'node:fs'
import {rig,fakeInput,sleep} from './lib.mjs'
const [dir,port,part='0/1',model]=process.argv.slice(2),[k,n]=part.split('/').map(Number)
const clips=JSON.parse(readFileSync(dir+'/clips.json')).filter((c,i)=>i%n===k)
const r=await rig(+port,{model:model||undefined}),rows=[]
try{
 const o=await r.tab('/output?role=test'),s=await r.tab('/',fakeInput)
 await s.until(`document.querySelectorAll('#results .item').length>3&&!document.getElementById('go').disabled`,12000)
 await s.ev(`(async()=>{window.D=(await import('/studio.js')).debug;window.__pins=[];document.getElementById('listen').click()})()`)
 if(!await s.until(`document.getElementById('listen').textContent==='Stop'`,50000))throw Error('did not start listening: '+await s.ev(`document.getElementById('heard').textContent`))
 await s.ev(`setInterval(()=>{for(const m of [D.desk.pinned,D.desk.next])if(m&&!__pins.some(p=>p.key===m.key))__pins.push({key:m.key,t:Date.now(),why:''});for(const p of __pins){const m=[D.desk.pinned,D.desk.next].find(m=>m?.key===p.key);if(m)p.why=D.desk.why(m)}},20)`)
 for(const c of clips){
   await s.ev(`document.getElementById('clear').click()`);await sleep(250)
   await s.ev(`D.desk.dismiss(D.desk.next?.id);D.desk.dismiss(D.desk.pinned?.id);__pins.length=0;document.getElementById('clearSuggest').click();document.getElementById('auto').click()`)
   const base=(await r.state()).rev,armed=await s.ev('D.desk.armed')
   const p=await s.ev(`__play('${readFileSync(`${dir}/${c.id}.wav`).toString('base64')}')`),sends=[];let seen=base,drawn=0
   const end=p.at+c.seconds*1000+(+process.env.TAIL||1900),text=new Set()
   while(Date.now()<end){
     const m=await r.state();if(m.rev!==seen){seen=m.rev;if(m.slide){sends.push(m.slide.key);await o.until(`+document.getElementById('screen').dataset.rev===${m.rev}`,2000);const d=await o.ev(`({t:+document.getElementById('screen').dataset.renderedAt,x:document.querySelector('.cite b')?.textContent})`);if(!drawn)drawn=d.t;if(d.x!==m.slide.key)sends.push('RENDER MISMATCH '+d.x)}}
     await sleep(40)
   }
   const x=await s.ev(`({pins:__pins.slice(),heard:document.getElementById('heard').textContent,sug:[...document.querySelectorAll('#suggestions .item')].map(e=>e.dataset.key),v:D.verifier.times.slice(-3)})`),at=p.at+c.refEnd*1000
   const pin=x.pins.find(q=>q.key===c.want),first=x.pins[0]?.t
   rows.push({id:c.id,want:c.want,mixed:c.mixed,armed,sends,pins:x.pins.map(q=>q.key+' ('+q.why+')'),candMs:c.want&&(pin||sends[0]===c.want)?Math.round((pin?.t??drawn)-at):null,liveMs:sends[0]===c.want&&drawn?drawn-at|0:null,heard:x.heard,sug:x.sug.slice(0,3),verifyMs:x.v})
 }
}catch(e){console.log('ERROR',e.message);process.exitCode=1}
finally{await r.done()}
writeFileSync(`${dir}/result-${port}.json`,JSON.stringify({rows,errors:r.errors,external:[...r.urls].filter(u=>/^(https?|wss?):/.test(u)&&!u.startsWith(r.B))}))
console.log(port,'done',rows.length,'errors',r.errors.length)
