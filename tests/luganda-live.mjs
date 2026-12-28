// Luganda sound through the whole app. node tests/luganda-live.mjs clipDir port [shotdir]
import {readFileSync} from 'node:fs'
import {rig,fakeInput,sleep} from './lib.mjs'
const [dir,port,d]=process.argv.slice(2),r=await rig(+port,{size:[1280,800]});let bad=0
const ok=(n,v,x='')=>{console.log(v?'PASS':'FAIL',n,x);if(!v)bad++}
try{const s=await r.tab('/',fakeInput),play=id=>s.ev(`__play('${readFileSync(`${dir}/${id}.wav`).toString('base64')}')`)
 await s.until(`document.querySelectorAll('#results .item').length>3&&!document.getElementById('go').disabled`,15000)
 await s.ev(`(async()=>{window.D=(await import('/studio.js')).debug;window.LT=[];const f=fetch;window.fetch=async(u,o)=>{const t=performance.now(),x=await f(u,o);if(u==='/verify-luganda'&&window.SAY)return new Response(JSON.stringify({text:SAY,ms:1}));if(u==='/verify-luganda'){const c=x.clone();c.json().then(j=>LT.push(Math.round(performance.now()-t)+' ms '+(j.text||j.error)))}return x};document.getElementById('listen').click()})()`)
 ok('listening',await s.until(`document.getElementById('listen').textContent==='Stop'`,50000));ok('off until switched on',(await r.state()).luganda==='off')
 await s.ev(`document.querySelector('header [data-open=settings]').click();document.getElementById('luganda').click()`);ok('starts when switched on',await s.until(`D.server.luganda==='ready'`,40000),(await r.state()).luganda)
 if(d){await sleep(300);await s.shot(d+'/x-lugset.png')}await s.press('Escape');await s.ev(`document.getElementById('auto').click()`);await sleep(300)
 await play('x0');console.log('computer voice, for information:',await s.until(`LT.length>1`,16000)&&await s.ev(`LT.join(' | ')`))
 // No recording of a spoken Luganda reference exists here yet, so the recognizer's words are supplied.
 await s.ev(`window.SAY='Tusome Yokaana essuula ey’okusatu, olunyiriri olw’ekkumi n’omukaaga awo'`);await play('x0');ok('a Luganda reference is offered',await s.until(`D.desk.pinned?.key==='John 3:16'`,16000),await s.ev(`LT.join(' | ')`));if(d)await s.shot(d+'/x-lugheard.png')
 await sleep(4000);ok('and never sent by itself, even in Auto-live',!(await r.state()).slide&&await s.ev('D.desk.armed'))
 await s.ev(`D.desk.dismiss(D.desk.pinned?.id);document.getElementById('clearSuggest').click()`);await s.ev(`window.SAY='Kubanga Katonda bwe yayagala ensi bw’atyo n’awaayo Omwana we'`);await play('x1');ok('a verse quoted in Luganda is suggested',await s.until(`document.querySelector('#suggestions .item[data-key="John 3:16"]')?.textContent.includes('Luganda words')`,14000))
 await s.ev(`document.querySelector('header [data-open=settings]').click();document.getElementById('luganda').click()`);ok('stops when switched off',await s.until(`D.server.luganda==='off'`,6000));ok('no page errors',!r.errors.length,r.errors.join().slice(0,200))
}catch(e){ok('run',false,e.stack)}finally{await r.done()}
await sleep(500);console.log(bad?bad+' FAILED luganda-live':'ALL PASS luganda-live');process.exit(bad?1:0)
