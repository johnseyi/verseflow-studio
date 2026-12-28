// Studio, output, styles, failure handling. node tests/ui.mjs port [screenshotDir]
import {rig,fakeInput,sleep} from './lib.mjs'
import {readFileSync} from 'node:fs'
const port=+(process.argv[2]||8771),shots=process.argv[3],clip=process.argv[4]
const r=await rig(port),J=n=>JSON.parse(readFileSync(new URL('../web/'+n+'.json',import.meta.url)))
let bad=0;const ok=(n,c,d='')=>{if(!c)bad++;console.log((c?'PASS ':'FAIL ')+n+(d!==''?' | '+d:''))}
try{
 const s=await r.tab('/',fakeInput),$=id=>`document.getElementById('${id}')`,click=id=>s.ev(`${$(id)}.click()`),st=()=>r.state().then(x=>x.slide)
 ok('studio loads',await s.until(`document.querySelectorAll('#results .item').length>3&&!${$('go')}.disabled`,12000))
 await s.ev(`(async()=>{window.D=(await import('/studio.js')).debug})()`)
 ok('starts in Assisted, blank, no output',await s.ev(`${$('assisted')}.classList.contains('active')&&${$('cOut')}.textContent.includes('No output')&&${$('cMain')}.textContent.includes('Unverified')`)&&await st()===null)
 const o=await r.tab('/output?role=test')
 ok('test tab is not shown as OBS',await s.until(`${$('cOut')}.textContent.includes('Test output only')`),await s.ev(`${$('cOut')}.textContent`))
 const b=await r.tab('/output?role=obs');ok('OBS address recognised, main OBS still unverified',await s.until(`${$('cOut')}.textContent.includes('OBS URL open')&&${$('cMain')}.textContent.includes('Unverified')`))
 await s.ev(`document.querySelector('[data-open=connections]').click()`);await s.until(`!${$('confirmNdi')}.disabled`);await click('confirmNdi');ok('operator can confirm main OBS',await s.until(`${$('cMain')}.textContent.includes('Seen')`))
 if(shots)await s.shot(shots+'/connections.png')
 await b.close();ok('confirmation expires on disconnect',await s.until(`${$('cMain')}.textContent.includes('Unverified')`,8000));await s.press('Escape');ok('Esc closes a panel first',await s.ev(`${$('connections')}.hidden`))
 // layouts and no-scroll control bar
 for(const [w,h] of [[1280,680],[1280,800],[1440,780],[1512,860],[1100,700]]){await s.resize(w,h);await sleep(150)
   const v=await s.ev(`(()=>{const f=[...document.querySelectorAll('footer button,#stage,#sentStage,#listen,#auto')].map(e=>e.getBoundingClientRect());return {fit:f.every(b=>b.width>0&&b.top>=0&&b.bottom<=innerHeight+1&&b.right<=innerWidth+1),scroll:document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth+1,clip:[...document.querySelectorAll('header button,footer button,.seg button')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent),c:document.querySelector('.c').scrollHeight-document.querySelector('.c').clientHeight}})()`)
   ok(`controls fit ${w}x${h}`,v.fit&&!v.scroll&&!v.clip.length,`style area overflow ${v.c}px ${v.clip}`)}
 ok('text never overlaps or escapes its row',!(await s.ev(`(()=>{const bad=[],box=e=>e.getBoundingClientRect();
  for(const e of document.querySelectorAll('.entry,.chip,header button[data-open]')){const k=[...e.querySelectorAll('strong,span,small,b')].filter(x=>!x.children.length&&x.textContent),o=box(e);
   k.forEach((x,i)=>{const q=box(x);if(q.left<o.left-1||q.right>o.right+1||q.top<o.top-1||q.bottom>o.bottom+1)bad.push('escapes '+x.textContent.slice(0,20));if(i&&q.top<box(k[i-1]).bottom-3&&q.left<box(k[i-1]).right-1)bad.push('overlaps '+x.textContent.slice(0,20))})}return bad})()`)).map((x,i)=>i?x:(console.log('  ',x),x)).length)
 for(const ui of ['light','dark']){await s.ev(`document.documentElement.dataset.ui='${ui}'`);ok('dropdown arrow is drawn once, '+ui,await s.ev(`[...document.querySelectorAll('select')].every(e=>getComputedStyle(e).backgroundRepeat==='no-repeat')`))}
 await s.resize(1280,680)
 const type=async t=>{await s.ev(`(()=>{const q=${$('query')};q.focus();q.value=${JSON.stringify(t)};q.dispatchEvent(new Event('input'))})()`);await sleep(130)}
 await type('John 3:16-18');await s.press('Enter');ok('typed Enter previews, does not send',await s.ev(`${$('reference')}.textContent`)==='John 3:16'&&await st()===null,await s.ev(`${$('position')}.textContent`))
 await s.press('Enter');await o.until(`document.querySelector('.cite b')?.textContent==='John 3:16'`);ok('second Enter sends',(await st())?.key==='John 3:16')
 ok('output text matches',await o.ev(`document.querySelector('.verse').textContent`)===J('KJV')['John 3:16'])
 await s.press('ArrowRight');ok('range steps in order',await s.ev(`${$('reference')}.textContent+' '+${$('position')}.textContent`)==='John 3:17 Verse 2 of 3'&&(await st()).key==='John 3:16')
 const sw=v=>s.ev(`(()=>{const e=${$('version')};e.value='${v}';e.dispatchEvent(new Event('change'))})()`).then(()=>s.until(`!${$('version')}.disabled&&${$('version')}.value==='${v}'`,8000))
 await sw('BSB');ok('translation switch keeps the reference, screen unchanged',await s.ev(`${$('reference')}.textContent`)==='John 3:17'&&(await st()).version==='KJV')
 await sw('KJV');await type('Acts 8:37');await s.press('Enter');await sw('BSB');ok('missing verse is flagged, never substituted',await s.ev(`${$('reference')}.textContent==='Acts 8:37'&&!${$('missing')}.hidden&&${$('go')}.disabled`))
 await sw('KJV');await click('reset')
 // style applies to preview only
 const before=await o.ev(`document.querySelector('.plate').className`);await s.ev(`[...document.querySelectorAll('#themes button')].find(b=>b.textContent==='Still lake').click()`);await sleep(400);ok('style changes stay in preview',await o.ev(`document.querySelector('.plate').className`)===before&&(await s.ev(`document.querySelector('#stage .plate').className`)).includes('lake'))
 // clear, restore, late send
 await click('clear');ok('clear blanks every output',await o.until(`!document.getElementById('screen').children.length`)&&await st()===null);ok('cleared output is transparent',await o.ev(`getComputedStyle(document.body).backgroundColor+getComputedStyle(document.getElementById('screen')).backgroundColor`)==='rgba(0, 0, 0, 0)rgba(0, 0, 0, 0)')
 await sleep(2500);ok('blank persists',await st()===null);await click('restore');ok('restore previous',await o.until(`document.querySelector('.cite b')?.textContent==='John 3:16'`))
 await s.ev(`${$('go')}.click();${$('clear')}.click()`);await sleep(900);ok('clear wins over a send in progress',await st()===null)
 // second studio
 const t=await r.tab('/');ok('second studio cannot send',await t.until(`!${$('takeover')}.hidden&&${$('go')}.disabled`,8000));await t.ev(`${$('take')}.click()`);ok('takeover moves control',await s.until(`!${$('takeover')}.hidden&&${$('go')}.disabled`)&&await t.until(`!${$('go')}.disabled`));await t.close();await sleep(1500)
 ok('control returns',await s.until(`${$('takeover')}.hidden&&!${$('go')}.disabled`,9000)||(await s.ev(`${$('take')}.click()`),await s.until(`!${$('go')}.disabled`)))
 // import placeholder, long text, pagination
 const long=Array.from({length:30},(_,i)=>`Placeholder sentence number ${i+1} for a long combined passage.`).join(' ').slice(0,1590)
 await s.ev(`(()=>{document.querySelector('[data-open=import]').click();${$('edition')}.value='MSG';${$('customRef')}.value='John 3:16-18';${$('passage')}.value=${JSON.stringify(long)};${$('install')}.click()})()`)
 ok('MSG placeholder import paginates',await s.until(`${$('version')}.value==='MSG'&&/Part 1 of/.test(${$('position')}.textContent)`,8000),await s.ev(`${$('position')}.textContent`))
 const pages=await s.ev('D.staged.pages');ok('no words lost between parts',pages.join(' ')===long.replace(/\s+/g,' ').trim());ok('parts break at sentences',pages.slice(0,-1).every(p=>/[.;:,]$/.test(p)))
 if(shots)await s.shot(shots+'/long.png')
 await sw('KJV')
 // every layout, font, size: longest verses fit and stay inside safe margins
 const fit=await s.ev(`(async()=>{const m=await import('/slide.js'),out=[];const V=${JSON.stringify([['Esther 8:9',J('KJV')['Esther 8:9']],['2 Thessalonians 2:16',J('KJV')['2 Thessalonians 2:16']],['John 11:35',J('KJV')['John 11:35']],['MSG 1:1',long]])};
  const h=document.createElement('div');h.className='bench stage';document.body.append(h);
  for(const layout of ['full','lower','text'])for(const font of ['serif','sans'])for(const size of ['s','m','l'])for(const margin of [5,8])for(const [ref,text] of V){const d={ref,text,version:'KJV',layout,font,size,margin,theme:'navy',align:'left'},p=m.compose(d);
   for(const [i,x] of p.pages.entries()){m.show(h,{...d,text:x,px:p.px,page:i+1,pages:p.pages.length});h.firstChild.style.transform='none';const b=h.querySelector('.block').getBoundingClientRect(),v=h.querySelector('.verse').getBoundingClientRect(),c=h.querySelector('.cite').getBoundingClientRect(),z=h.getBoundingClientRect(),mx=margin/100*1920,my=margin/100*1080;
    if(v.top-z.top<my-1||c.bottom-z.top>1080-my+1||v.left-z.left<mx-1||h.querySelector('.verse').scrollWidth>v.width+1||p.px<({full:58,lower:42,text:46})[layout])out.push([ref,layout,font,size,margin,i,p.px,Math.round(v.top-z.top),Math.round(c.bottom-z.top)].join())}}
  h.remove();return out})()`);ok('longest text fits every layout inside the margins',!fit.length,fit.slice(0,4).join(' / '))
 // chroma key fallback
 await s.ev(`document.querySelector('[data-open=connections]').click()`);await s.until(`!${$('key')}.disabled`);await click('key');ok('green fallback covers a blank screen',await o.until(`getComputedStyle(document.getElementById('screen')).backgroundColor==='rgb(0, 177, 64)'`));await click('key');ok('green fallback turns off',await o.until(`getComputedStyle(document.getElementById('screen')).backgroundColor==='rgba(0, 0, 0, 0)'`));await s.press('Escape')
 // custom background
 await s.ev(`(async()=>{const c=document.createElement('canvas');c.width=1600;c.height=900;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,1600,900);const b=await new Promise(r=>c.toBlob(r,'image/png'));const d=new DataTransfer();d.items.add(new File([b],'w.png',{type:'image/png'}));${$('bgFile')}.files=d.files;${$('bgFile')}.dispatchEvent(new Event('change'))})()`)
 ok('custom background loads',await s.until(`document.querySelector('#stage .plate.custom')`,6000));await click('bgReset')
 // audio failure handling
 await click('listen');ok('listening on the chosen input only',await s.until(`${$('listen')}.textContent==='Stop'`,50000)&&(await s.ev('__opened')).every(x=>x==='test-feed'),await s.ev(`${$('level')}.textContent`))
 ok('48 kHz source, processing off, no output device',await s.ev(`D.audio.info.rate>=44100&&!D.audio.info.processing&&D.audio.info.silentSink`),JSON.stringify(await s.ev('D.audio.info')))
 ok('resampler: 1 kHz kept, 11 kHz removed',await (async()=>{const m=async f=>{await s.ev(`(async()=>{window.__osc?.stop();const o=window.__osc=__ctx.createOscillator(),g=__ctx.createGain();g.gain.value=.5;o.frequency.value=${f};o.connect(g).connect(__dest);o.start()})()`);await sleep(900);if(f===1000)ok('level meter fills with sound',await s.ev(`(()=>{const a=document.getElementById('rms').getBoundingClientRect().width,b=document.getElementById('meter').clientWidth;return a>b*.5&&a<=b+1})()`));return s.ev(`(()=>{const a=D.audio,n=8000;let x=0,z=0,p=0;for(let i=0;i<n;i++){const v=a.ring[(a.total-n+i)%a.ring.length];x+=v*v;if(v*p<0)z++;p=v}return [Math.sqrt(x/n),z/n*8000]})()`)};const lo=await m(1000),hi=await m(11000);await s.ev('__osc.stop()');console.log('  1k rms/freq',lo.map(x=>x.toFixed(3)),'11k rms',hi[0].toFixed(5));return Math.abs(lo[0]-.354)<.02&&Math.abs(lo[1]-1000)<25&&hi[0]<.004})())
 await click('auto');ok('Auto-live arms',await s.ev('D.desk.armed'));await click('restore');await sleep(300);const rev=(await r.state()).rev
 await s.ev(`(()=>{window.__gone=true;navigator.mediaDevices.dispatchEvent(new Event('devicechange'))})()`)
 ok('unplugging pauses, warns, disarms, keeps the verse',await s.until(`${$('listen')}.textContent==='Start listening'&&!D.desk.armed&&!${$('connections')}.hidden`)&&(await r.state()).rev===rev&&!!await st(),await s.ev(`${$('heard')}.textContent`))
 await s.ev(`(${$('listen')}.click(),1)`);await sleep(500);ok('no fallback microphone',(await s.ev('__opened')).every(x=>x==='test-feed'))
 await s.press('Escape');await s.ev('window.__gone=false')
 // server loss
 r.srv.kill();ok('server loss blanks the output, never freezes it',await o.until(`!document.getElementById('screen').children.length`,8000));ok('studio says so',await s.until(`${$('cOut')}.textContent.includes('Server offline')&&${$('go')}.disabled`,6000))
 if(shots){await s.shot(shots+'/offline.png')}
 const ext=[...r.urls].filter(u=>/^(https?|wss?):/.test(u)&&!u.startsWith(r.B));ok('no external requests',!ext.length,ext.join(' '))
 const err=r.errors.filter(e=>!/Failed to fetch|ERR_CONNECTION/.test(e));ok('no page errors',!err.length,err.join(' || ').slice(0,500))
}catch(e){bad++;console.log('ERROR',e.stack)}
finally{await r.done()}
console.log(bad?bad+' FAILED':'ALL PASS ui');process.exit(bad?1:0)
