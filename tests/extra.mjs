// Luganda, two languages, search by meaning and the service record. node tests/extra.mjs port [shotdir]
import {rig,fakeInput,sleep} from './lib.mjs'
const r=await rig(+process.argv[2]||8865,{verifier:false,size:[1280,800]}),d=process.argv[3];let bad=0
const ok=(n,v,x='')=>{console.log(v?'PASS':'FAIL',n,x);if(!v)bad++}
try{
 const o=await r.tab('/output?role=test'),s=await r.tab('/',fakeInput),$=id=>`document.getElementById('${id}')`,pick=(id,v)=>s.ev(`(()=>{const e=${$(id)};const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(e,'${v}');e.dispatchEvent(new Event('change',{bubbles:true}))})()`)
 await s.until(`document.querySelectorAll('#results .item').length>3&&!${$('go')}.disabled`,12000);await s.ev(`(async()=>{window.D=(await import('/studio.js')).debug})()`)
 const seen=t=>o.until(`document.querySelector('.verse')?.textContent.startsWith(${JSON.stringify(t)})`,5000)
 ok('search by meaning loads',await s.until(`D.state.meaning==='ready'`,30000),await s.ev('D.state.meaning'))
 await s.ev(`${$('query')}.value='god will supply everything you need';${$('query')}.dispatchEvent(new Event('input'))`)
 ok('typed in your own words',await s.until(`[...document.querySelectorAll('#results .item')].slice(0,14).some(e=>e.dataset.key==='Philippians 4:19')`,6000));if(d)await s.shot(d+'/x-search.png');await s.ev(`${$('reset')}.click()`)
 await s.ev(`${$('go')}.click()`);ok('English alone',await seen('For God so loved'))
 await s.ev(`document.querySelector('header [data-open=settings]').click()`);await pick('second','LUG');await s.until(`D.staged.others?.length`,5000);if(d){await sleep(300);await s.shot(d+'/x-settings.png')}
 await s.press('Escape');ok('nothing changes on screen until Send',await o.ev(`document.querySelectorAll('.verse').length`)===1);await s.ev(`${$('go')}.click()`)
 ok('both languages on screen',await o.until(`document.querySelector('.second')?.textContent.startsWith('“Kubanga Katonda')`,5000),await o.ev(`document.querySelector('.cite').textContent`));if(d){await sleep(300);await s.shot(d+'/x-both.png');await o.shot(d+'/x-output.png')}
 const long=await s.ev(`(async()=>{const m=await import('/slide.js'),[a,b]=await Promise.all(['KJV','LUG'].map(async f=>(await fetch('/'+f+'.json')).json())),keys=Object.keys(a).sort((x,y)=>a[y].length+b[y].length-a[x].length-b[x].length),pickd=[...keys.slice(0,60),...keys.filter((k,i)=>i%700===0)],box=document.createElement('div');box.style.cssText='position:fixed;left:-9999px;width:1920px;height:1080px';document.body.append(box);const bad=[];let small=999
  for(const k of pickd)for(const size of ['s','m','l']){const st={layout:'full',theme:'navy',size,font:'serif'},p=m.compose({text:a[k],text2:b[k],version2:'LUG',ref:k,version:'KJV',...st});small=Math.min(small,p.px*.76);if(p.pages.join(' ')!==a[k].replace(/\\s+/g,' ').trim()||p.others.join(' ')!==b[k].replace(/\\s+/g,' ').trim())bad.push(k+' text lost')
   p.pages.forEach((t,i)=>{m.show(box,{text:t,text2:p.others[i],version2:'LUG',ref:k,version:'KJV',...st,px:p.px,page:i+1,pages:p.pages.length});const e=box.querySelector('.block'),q=[...e.children];const top=q[0].offsetTop,end=q.at(-1).offsetTop+q.at(-1).offsetHeight;if(top<-1||end>e.clientHeight+1)bad.push(k+' '+size+' '+(i+1))})}box.remove();return {bad:bad.slice(0,8),n:bad.length,tried:pickd.length,small}})()`)
 ok('two languages always fit, no words lost',!long.n,JSON.stringify(long))
 await pick('version','LUG');await s.until(`D.state.version==='LUG'&&!D.state.loading`,8000);await s.ev(`${$('go')}.click()`);ok('Luganda alone',await seen('“Kubanga Katonda')&&await o.ev(`!document.querySelector('.second')`))
 await s.ev(`D.desk.setInput(true);D.desk.hear({gen:D.desk.gen,text:'romans chapter eight verse twenty eight',final:true})`);ok('English speech finds the Luganda verse',await s.until(`document.querySelector('.cand[data-key="Romans 8:28"] p')?.textContent.includes('Katonda')`,4000));if(d)await s.shot(d+'/x-luganda.png')
 await pick('version','KJV');await s.until(`D.state.version==='KJV'&&!D.state.loading`,8000)
 await s.ev(`document.querySelector('header [data-open=record]').click()`);ok('service record lists what was sent',await s.until(`document.querySelectorAll('#recordList li').length>=1`,4000),await s.ev(`[...document.querySelectorAll('#recordList li')].map(e=>e.textContent).join(' / ')`));if(d){await sleep(300);await s.shot(d+'/x-record.png')}
 const day=await r.json('/record');ok('record has the sends in order',day.rows.length===3&&day.rows.every(x=>x.ref==='John 3:16'&&x.how==='you'),JSON.stringify(day.rows).slice(0,200));ok('bad day is refused quietly',(await r.json('/record?day=../../x')).rows.length===3)
 ok('nothing contacted the internet',![...r.urls].some(u=>/^(https?|wss?):/.test(u)&&!u.startsWith(r.B)));ok('no page errors',!r.errors.length,r.errors.join().slice(0,300))
}catch(e){ok('run',false,e.stack)}finally{await r.done()}
console.log(bad?bad+' FAILED extra':'ALL PASS extra');process.exit(bad?1:0)
