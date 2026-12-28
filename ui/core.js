// Everything the studio does, without any drawing. React reads S and calls these functions.
// Recognition, choosing and publishing stay separate: audio.js, desk.js, send().
import {toast as say} from 'sonner'
import {clean,parser,Scripture,splitKey} from '../web/engine.js'
import {themes,layouts,defaults,compose,ready,style} from '../web/slide.js'
import {imported,merge} from '../web/storage.js'
import {reader} from '../web/cite.js'
import {suggest} from '../web/suggest.js'
import {luganda} from '../web/luganda.js'
import {Desk} from '../web/desk.js'
import {Audio,Verifier,kind,preload} from '../web/audio.js'

const $=id=>document.getElementById(id)
const put=(id,text)=>{const e=$(id);if(e&&e.textContent!==text)e.textContent=text}
export const me='s-'+crypto.randomUUID()
// Same storage names as versions 1 and 2, so saved verses, history and shortcuts carry over.
const prefs=JSON.parse(localStorage.getItem('studio')||'{}')
function remember(k,v){prefs[k]=v;localStorage.setItem('studio',JSON.stringify(prefs))}
const look={...defaults,...(prefs.theme in themes?{theme:prefs.theme}:{}),...(prefs.layout in layouts?{layout:prefs.layout}:{}),...prefs.look}

export const S={
 prefs,look,version:'',book:null,books:[],server:{epoch:0,viewers:[],verifier:{status:'off'}},mine:false,online:true,
 staged:{key:'',list:[],pages:[],page:0,px:0,missing:false},tab:'search',results:{keys:[],title:'Quick picks',range:null,q:'',id:0},
 suggested:[],second:{code:'',rows:null},meaning:'off',record:{days:[],day:'',rows:[]},heard:'Choose an input in Connections, then start listening.',phase:'off',drawer:null,confirmed:'',loading:false,
 input:{cls:'',words:'Not started',state:'off'},holdLeft:0,stereo:false,devices:[],named:false,has:{},importMsg:'',bgMsg:'',
 checking:false,checkOut:'',inHelp:'',permitMsg:'',instance:null,partial:null,failed:false,ui:prefs.ui==='light'?'light':'dark'
}
document.documentElement.dataset.ui=S.ui

// ---- Store
let tick=0,queued=false;const subs=new Set()
export const subscribe=f=>{subs.add(f);return()=>subs.delete(f)}
export const snapshot=()=>tick
let previousKey='',topChanged=0
function emit(){
 const p=desk.pinned
 if((p?.key||'')!==previousKey){if(previousKey&&p)topChanged=performance.now();previousKey=p?.key||''}
 S.partial=read&&desk.partial&&!p?read(desk.partial).at(-1):null
 tick++;subs.forEach(f=>f())
}
function soon(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;emit()})}
export function toast(message){say(message,{id:'one'})}
export const list=name=>prefs[name+S.version]||[]
export function setUi(ui){S.ui=ui;document.documentElement.dataset.ui=ui;remember('ui',ui);emit()}

// ---- Publishing. Everything on the public screen goes through send() or clearScreen().
let parse,read,limits={},airStyle=null,heardWords='',displayTimer,manualAt=0,outbox=0,flight=null,turn=0
async function post(path,data,signal){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:signal||AbortSignal.timeout(2500)})
 const x=await r.json();if(!r.ok&&r.status!==409)throw Error(x.error);return x
}
async function send(slide,reason){
 if(!S.mine){toast('Another studio tab is in control.');return false}
 const ticket=outbox,mine=++turn,epoch=S.server.epoch,abort=new AbortController();let timer;flight=abort
 try{
   // A slow font or picture may delay a send a little, but never cancel it. The newest send wins.
   await Promise.race([ready(slide).catch(()=>{}),new Promise(r=>setTimeout(r,1200))]);if(ticket!==outbox||mine!==turn)return false
   timer=setTimeout(()=>abort.abort(),2500)
   const x=await post('/send',{controller:me,epoch,id:crypto.randomUUID(),slide,reason},abort.signal)
   if(ticket!==outbox)return false
   accept(x)
   if(x.error){toast(x.error==='stale'?'Not sent: the screen was cleared first.':'Another studio tab is in control.');return false}
   desk.published(slide.key)
   const h=prefs['history'+slide.version]||[]
   if(h[0]!==slide.key){remember('history'+slide.version,[slide.key,...h.filter(k=>k!==slide.key)].slice(0,75));if(S.tab==='history')search()}
   return true
 }catch{if(ticket===outbox)toast('Not sent. Check that the VerseFlow Terminal window is still open.');return false}
 finally{clearTimeout(timer);if(flight===abort)flight=null}
}
export async function clearScreen(){
 outbox++;flight?.abort();desk.clear();verifier.cancel();relisten();emit()
 for(let n=0;n<3;n++)try{accept(await post('/clear',{controller:me}));toast('Screen cleared. Auto-live is off.');return}catch{await new Promise(r=>setTimeout(r,250))}
 toast('Could not reach the server to clear. Hide the scripture source in OBS.')
}
function accept(x){
 if(!x?.tag)return
 // Replies can cross. One from before the state already shown must not bring an old verse or setting back.
 if(x.boot===S.server.boot&&+x.tag.split('.')[1]<+S.server.tag.split('.')[1])return
 if(keyAsked!==null)x={...x,key:keyAsked}
 const was=S.server;S.server=x;S.online=true;S.mine=x.controller?.id===me
 if(!S.mine&&desk.armed)desk.setArmed(false)
 if(was.boot&&was.boot!==x.boot||S.confirmed&&!x.viewers.some(v=>v.id===S.confirmed))S.confirmed=''
 if(!x.slide&&desk.live)desk.live=null
 if((was.rev!==x.rev||was.boot!==x.boot)&&was.rev>=0&&x.epoch!==was.epoch&&was.boot===x.boot&&!x.slide&&desk.armed)desk.clear()
 desk.setVerifier(x.verifier.status==='ready');emit()
}
async function beat(first){
 try{accept(await post('/studio',{controller:me,claim:!!first}))}catch{S.online=false;if(desk.armed)desk.setArmed(false);emit()}
 setTimeout(beat,1000)
}
addEventListener('pagehide',()=>fetch('/studio',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({controller:me,release:true})}).catch(()=>{}))
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
export const takeOver=async()=>accept(await post('/studio',{controller:me,takeover:true}))
/** The switch moves at once and ignores older replies until its own last request is answered. */
let keyAsked=null,keyTicket=0
export async function setKey(on){
 const ticket=++keyTicket;keyAsked=on;S.server={...S.server,key:on};emit()
 try{const x=await post('/config',{controller:me,key:on});if(ticket===keyTicket)keyAsked=null;accept(x)}
 catch{if(ticket===keyTicket){keyAsked=null;S.server={...S.server,key:!on};emit()}toast('Could not change the green background. Check the VerseFlow Terminal window.')}
}

// ---- Preview
const slideFor=(key,s,part)=>({text:part.pages[part.page||0],...(part.others?{text2:part.others[part.page||0],version2:S.second.code}:{}),ref:key,version:S.version,key,...style(s),px:part.px,page:(part.page||0)+1,pages:part.pages.length})
/** The same verse in the second language, when one is chosen and the layout has room for it. */
const pair=(key,s)=>{const t=S.second.code!==S.version&&style(s).layout==='full'&&S.second.rows?.[key];return t?{text2:t,version2:S.second.code}:{}}
export async function setSecond(code){
 try{S.second={code,rows:code?await (await fetch('/'+code+'.json')).json():null};remember('second',code)}
 catch{S.second={code:'',rows:null};toast('Could not open the second translation.')}
 S.staged.page=0;layout()
}
const lookup=c=>S.book?S.book.resolve(c):[]
export function select(key,range,byHand=true){
 if(!S.book)return
 if(byHand)manualAt=Date.now()
 const real=S.book.rows[key]?key:lookup(splitKey(key))[0]
 S.staged={key:real||key,list:range?.length>1?range:[],pages:[],page:0,px:0,missing:!real}
 layout()
}
function layout(){
 const t=S.staged
 if(!S.book||!t.key)return
 if(!t.missing){const p=compose({text:S.book.rows[t.key],...pair(t.key,look),ref:t.key,version:S.version,...look});t.pages=p.pages;t.others=p.others;t.px=p.px;t.page=Math.min(t.page,p.pages.length-1)}
 emit()
}
export const stagedSlide=()=>S.staged.missing||!S.staged.pages.length?null:slideFor(S.staged.key,look,S.staged)
export function onScreenNow(){
 const s=stagedSlide(),live=S.server.slide
 return !!(s&&live&&s.key===live.key&&s.version===live.version&&s.page===live.page&&(s.text2||'')===(live.text2||'')&&JSON.stringify(style(s))===JSON.stringify(style(live)))
}
export function step(n){
 const t=S.staged,book=S.book
 if(!book||!t.key)return
 manualAt=Date.now()
 if(t.pages[t.page+n]!=null){t.page+=n;emit();return}
 const at=t.list.indexOf(t.key),i=book.keys.indexOf(t.key),inRange=at>=0&&t.list[at+n]
 const key=inRange||(i>=0?book.keys[i+n]:null)
 if(!key)return
 select(key,inRange?t.list:null)
 if(n<0&&S.staged.pages.length>1){S.staged.page=S.staged.pages.length-1;emit()}
}
export function go(){const s=stagedSlide();if(s&&!S.loading){airStyle={...look};manualAt=0;send(s,'manual')}}
export function restore(){if(S.server.previous)send(S.server.previous,'restore')}
export function toggleSave(key){const keys=list('saved');remember('saved'+S.version,keys.includes(key)?keys.filter(x=>x!==key):[key,...keys]);search(false)}
/** Style changes touch the preview only, until the next send. */
export function setLook(k,v){look[k]=v;remember('look',{...look});emit();layout()}

// ---- Voice
export const audio=new Audio()
let check=null,sweepAt=0,missedAt=0
export const verifier=new Verifier(r=>{
 if(r.check){if(check===r.check)check.better=r.text||check.better;return}
 if(!r.words)desk.verified(r)
 if(r.gen!==desk.gen||desk.held)return
 if(r.text){second={text:r.text,at:performance.now()};offerWords(r.text)}
 if(!r.words)again(r.gen)
})
export const desk=new Desk({
 read:t=>read?read(t):[],limit:b=>limits[b],lookup,holdMs:prefs.holdMs||6000,
 publish(m,reason){
   const key=m.keys[0],s=reason==='auto'?(airStyle||look):look,range=m.end?m.keys:null
   const part=compose({text:S.book.rows[key],...pair(key,s),ref:key,version:S.version,...s})
   if(reason!=='auto')airStyle={...look}
   send(slideFor(key,s,{...part,page:0}),reason==='auto'?'auto: both recognizers agree':'confirmed by operator')
   if(reason!=='auto'||!busyByHand())select(key,range,false)
 },
 verify(r){verifier.push({...r,audio:()=>audio.slice(r.from-5200)})},
 change(){soon()},now:()=>performance.now()
})
const busyByHand=()=>Date.now()-manualAt<20000||!!$('query')?.value||document.activeElement===$('query')
// Luganda reaches the English recognizers too, and each hears different nonsense in it. Real English they hear alike.
// So a verse is suggested only from words that both of them heard. Without a second recognizer, one has to do.
let second=null,first=[]
const long=t=>[...new Set(clean(t).split(' ').filter(w=>w.length>3))]
export function alike(a,b){const x=long(a),y=new Set(long(b));return x.length>1&&x.filter(w=>y.has(w)).length>=Math.max(2,x.length*.5)}
// After a pause the second recognizer sometimes answers with the words before it only, so a quotation that follows
// a reference is lost. Ask once more with just the last seconds. That answer is for suggestions, never for references.
function again(gen){
 const p=first.findLast(p=>p.done),now=performance.now()
 if(!p||p.asked||now-p.at>2500||slow()||p.text.split(' ').length<4||alike(p.text,second?.text||''))return
 p.asked=true;verifier.push({gen,words:true,audio:()=>audio.slice(p.at-2800)})
}
function offerWords(text){
 if(!S.book||check)return
 if(desk.verifier){
   const now=performance.now();if(!second||now-second.at>6000)return
   text=second.text;if(!alike(text,first.filter(x=>now-x.at<14000).map(x=>x.text).join(' ')))return
 }
 if(clean(text)===heardWords)return
 heardWords=clean(text)
 if(read(text).some(c=>c.complete))return
 const s=suggest(S.words||S.book,text).filter(x=>S.book.rows[x.key]);if(s.length)offerList(s)
 if(clean(text).split(' ').length>=6)like(text,6).then(found=>{
   const near=found.filter(x=>x.score>=NEAR).slice(0,2)
   if(near.length&&!desk.held&&S.phase==='on')offerList([...s,...near.filter(x=>!s.some(y=>y.key===x.key)).map(x=>({...x,words:[],near:true}))].slice(0,5))
 })
}
const offerList=s=>{if(!$('suggestions')?.matches(':hover')){S.suggested=s;emit()}}

// Same meaning in other words. A separate thread answers, so it can never hold up the desk. Suggestions only.
export const NEAR=.87
let thinker=null,asked=0;const answers=new Map()
function think(){
 if(thinker)return
 S.meaning='loading';thinker=new Worker('/meaning.js',{type:'module'})
 thinker.onerror=()=>{S.meaning='failed';for(const f of answers.values())f([]);answers.clear();emit()}
 thinker.onmessage=({data:d})=>{
   if(d.ready||d.failed){S.meaning=d.ready?'ready':'failed';emit();return}
   for(const [id,f] of answers)if(id<=d.id){answers.delete(id);f(id===d.id?d.found.filter(x=>S.book?.rows[x.key]):[])}
 }
}
const like=(text,max)=>S.meaning!=='ready'?Promise.resolve([]):new Promise(f=>{const id=++asked;answers.set(id,f);thinker.postMessage({id,text,max})})
// ---- Luganda. A slower recognizer of its own, switched on by hand. It only ever suggests.
let lugAt=0,lugBusy=false,lugBook=null,lugWas=''
export async function setLuganda(on){
 remember('luganda',on);emit()
 try{
   if(on&&!lugBook)lugBook=new Scripture(await (await fetch('/LUG.json')).json())
   const x=await post('/luganda',{controller:me,on});accept(x);if(x.error)toast('Another studio tab is in control.')
 }catch{toast('Could not switch Luganda listening. Check the VerseFlow Terminal window.')}
}
async function hearLuganda(now){
 lugAt=now;const gen=desk.gen,pcm=audio.slice(now-9000);if(!pcm)return
 lugBusy=true
 try{
   const r=await fetch('/verify-luganda',{method:'POST',headers:{'Content-Type':'audio/pcm'},body:pcm.buffer,signal:AbortSignal.timeout(12000)});if(!r.ok)return
   const {text}=await r.json();if(!prefs.luganda||gen!==desk.gen||desk.held||S.phase!=='on')return
   const said=luganda(text);if(said.length){desk.verified({gen,text:said.join('. '),open:true,source:'luganda'});return}
   if(!lugBook||clean(text)===lugWas)return
   lugWas=clean(text);const s=suggest(lugBook,text).filter(x=>x.run>=4&&S.book.rows[x.key]).slice(0,2)
   if(s.length)offerList([...s.map(x=>({...x,lug:true})),...S.suggested.filter(x=>!s.some(y=>y.key===x.key))].slice(0,5))
 }catch{}finally{lugBusy=false}
}
export function clearSuggestions(){S.suggested=[];emit()}
function hear(text){S.heard=text;soon()}
function onText({gen,text,final}){
 if(check){if(final){check.text+=' '+text;check.live=''}else check.live=text;return}
 if(!desk.hear({gen,text,final}))return
 if(!first.length||first.at(-1).done)first=[...first.slice(-5),{}]
 Object.assign(first.at(-1),{text,at:performance.now(),done:final})
 hear('“'+text.split(' ').slice(-13).join(' ')+'”')
 if(final)secondLook(text)
 if(final||text.split(' ').length%5===0)offerWords(text)
}
const digit='(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)'
const nearMiss=new RegExp('\\b(?:chapter|verses?|'+digit+' '+digit+')\\b')
/** Extra checks only help while answers are quick. On a busy Mac they would get in the way of real references. */
const slow=()=>{const t=verifier.times.slice(-5).sort((a,b)=>a-b);return t.length>0&&t[t.length>>1]>350}
/** The first recognizer finished a phrase without a reference. Ask the second one now, for review only. */
function secondLook(text){
 const now=performance.now()
 if(!desk.verifier||now-missedAt<900||(text.split(' ').length<2||slow())&&!nearMiss.test(text)||read(text).some(c=>c.complete))return
 missedAt=sweepAt=now;const gen=desk.gen;verifier.push({gen,audio:()=>audio.slice(now-7500)})
}
const relisten=()=>audio.listen(desk.held&&!check?null:desk.gen)
export async function start(){
 if(S.phase!=='off')return true
 if(!prefs.device){openDrawer('connections');toast('Choose the audio input first.');return false}
 S.phase='loading';S.heard='Loading the offline speech model…';emit()
 try{
   const ok=await audio.start(prefs.device,{onText,onLevel:meter,onLost:lost})
   if(!ok){S.phase='off';emit();return false}
   S.phase='on';desk.setInput(true);if(prefs.ptt)desk.setHeld(true)
   relisten();S.heard=prefs.ptt?'Hold down L to listen.':'Listening for a Bible reference.';devices();emit();return true
 }catch(e){
   console.warn(e.name,e.message);S.phase='off'
   S.heard=({NotAllowedError:'Allow microphone access for this page in Chrome, and for Chrome in System Settings.',NotFoundError:'The chosen input is not connected. Choose again in Connections.',OverconstrainedError:'The chosen input is not connected. Choose again in Connections.',NotReadableError:'Another app is blocking this input.',NoDevice:'Choose an audio input in Connections.',WrongDevice:'A different input opened, so listening was stopped.'})[e.name]||'Could not start. Use Chrome and check the input.'
   emit();return false
 }
}
export function stop(message='Not listening.'){
 audio.stop();verifier.cancel();desk.setInput(false);desk.setHeld(false);check=null;S.checking=false;S.phase='off'
 S.heard=message;meter({rms:-90,peak:-90});emit()
}
/** The displayed verse stays. Nothing else is opened. The operator must start again. */
function lost(why){stop(why+' The screen was not changed. Reconnect it, then press Start listening.');openDrawer('connections');toast(why+' Listening is paused.')}
navigator.mediaDevices?.addEventListener('devicechange',async()=>{const d=await devices();if(S.phase==='on'&&!d.some(x=>x.deviceId===prefs.device))lost('The audio input was disconnected.')})
export function setHeld(on){desk.setHeld(on);verifier.cancel();relisten();if(S.phase==='on')S.heard=on?'Voice is on hold.':'Listening for a Bible reference.';emit()}
export const toggleHold=()=>{if(S.phase==='on')setHeld(!desk.held)}
export function setAuto(on){
 if(!on)desk.setArmed(false)
 else if(desk.setArmed(true))toast('Auto-live is on until you clear, stop or lose the input.')
 else toast(!S.mine?'Another studio tab is in control.':S.phase!=='on'?'Start listening first.':desk.held?'Resume voice first.':'Auto-live needs the second recognizer, which is not ready.')
 emit()
}
export function sendCandidate(id){
 if(!S.mine){toast('Another studio tab is in control.');return}
 const m=desk.pinned?.id===id?desk.pinned:desk.next?.id===id?desk.next:null
 if(!m)return
 if(m===desk.pinned&&performance.now()-topChanged<300){toast('That reference just changed. Check it, then press again.');return}
 manualAt=0;desk.commit(m,'operator')
}
// Level numbers change ten times a second, so they are written straight to the page.
function meter({rms,peak}){
 const p=x=>Math.max(0,Math.min(1,(x+60)/60)),r=$('rms'),k=$('peak')
 if(r)r.style.transform='scaleX('+p(rms)+')';if(k)k.style.left='calc('+100*p(peak)+'% - 2px)'
}
const inputWords={off:['','Not started'],nosamples:['bad','No audio arriving'],silent:['bad','Connected, pure silence'],clipping:['bad','Too loud, clipping'],quiet:['warn','Very quiet'],ok:['ok','Signal OK']}
const inputHelp={off:'',nosamples:'The device is open but sends nothing. Unplug and reconnect it, or restart OBS audio monitoring.',silent:'The device is open but the feed is empty. On the Mac check that the NDI source is set to Monitor Only and OBS monitors to BlackHole 2ch.',clipping:'Lower the level on the sending filter, not the main mix.',quiet:'Someone may simply not be speaking. If they are, raise the level of the test send.',ok:''}
const ago=ms=>ms<1500?'Now':ms<60000?Math.round(ms/1000)+' seconds ago':Math.round(ms/60000)+' minutes ago'
setInterval(()=>{
 desk.busy=!!S.drawer;desk.tick()
 const now=performance.now(),state=audio.state(),on=S.phase==='on'
 if(on&&!desk.held&&!check&&desk.verifier&&now-sweepAt>(slow()?4000:2200)&&now-audio.lastSound<1500){
   // Background check for references the first recognizer missed. Results are for review only.
   sweepAt=now;const gen=desk.gen;verifier.push({gen,open:true,audio:()=>audio.slice(now-8000)})
 }
 if(on&&!desk.held&&!check&&prefs.luganda&&S.server.luganda==='ready'&&!lugBusy&&now-lugAt>3500&&now-audio.lastSound<2500)hearLuganda(now)
 const [cls,words]=S.phase==='loading'?['warn','Starting…']:inputWords[state]
 put('level',on?words+', '+audio.levels.rms.toFixed(0)+' dBFS':S.phase==='loading'?'Starting…':'Input off')
 put('inLevel',on?`${audio.levels.rms.toFixed(0)} dBFS, peak ${audio.levels.peak.toFixed(0)} dBFS`:'—')
 put('inLast',audio.lastSound?ago(now-audio.lastSound):'—')
 const help=on?inputHelp[state]||(kind(audio.info.label)==='rehearsal'?'This is the laptop’s own microphone. Use it for rehearsal only.':audio.info.processing?'This input is applying voice processing. Prefer BlackHole or a direct mixer feed.':''):''
 const left=desk.holdUntil-now>0&&desk.live?Math.ceil((desk.holdUntil-now)/1000):0,stereo=on&&!!audio.stereo
 if(words!==S.input.words||left!==S.holdLeft||stereo!==S.stereo||help!==S.inHelp){S.input={cls,words,state};S.holdLeft=left;S.stereo=stereo;S.inHelp=help;emit()}
},100)

// ---- Library
const presets=['John 3:16','Psalms 23:1','Philippians 4:13','Romans 8:28','Jeremiah 29:11','Genesis 1:1','Proverbs 3:5','Isaiah 41:10','Matthew 6:33','Psalms 46:10','Hebrews 11:1','1 Corinthians 13:4']
export function search(reset=true){
 const book=S.book;if(!book)return
 const q=$('query')?.value.trim()||'';let title='',keys=[],range=null
 if(S.tab!=='search'){
   keys=list(S.tab).filter(k=>book.rows[k]);title=S.tab==='saved'?'Saved verses':'Recently sent'
   if(q){const r=new Set(book.resolve(parse(q)));keys=keys.filter(k=>r.has(k)||(k+' '+book.rows[k]).toLowerCase().includes(q.toLowerCase()))}
 }else if(q){
   const r=parse(q);keys=r?book.resolve(r):book.search(q);title=keys.length+' result'+(keys.length!==1?'s':'')
   range=r?.end?keys:null
   if(!r&&clean(q).split(' ').length>=3)like(q,12).then(found=>{ // typed in the user's own words
     const now=$('query')?.value.trim();if(now!==q||S.tab!=='search'||S.results.q!==q)return
     const more=found.map(x=>x.key).filter(k=>!keys.slice(0,50).includes(k));if(!more.length)return
     const first=keys.slice(0,keys.length>8?8:keys.length);S.results={...S.results,keys:[...first,...more,...keys.slice(first.length).filter(k=>!more.includes(k))],near:more,title:'Same words first, then similar meaning'};emit()
   })
 }else{
   keys=presets.filter(k=>book.rows[k]);title='Quick picks'
   if(['MSG','NLT'].includes(S.version)||!keys.length){keys=book.keys;title='Available passages'}
 }
 S.results={keys,title,range,q,id:S.results.id+(reset?1:0)};emit()
}
export function setTab(tab){S.tab=tab;$('query').value='';search()}
export function resetSearch(){$('query').value='';S.tab='search';search()}
export function typed(){clearTimeout(displayTimer);displayTimer=setTimeout(search,85)}
export function queryKey(e){
 if(e.key==='Enter'){e.preventDefault();clearTimeout(displayTimer);search();if(S.results.keys.length&&S.results.q){select(S.results.keys[0],S.results.range);e.target.blur()}}
 else if(e.key==='Escape'){e.stopPropagation();resetSearch();e.target.blur()}
}
export function openChapter(chapter,first){closeDrawer();S.tab='search';$('query').value=chapter;select(first);search()}

// ---- Keys
let talking=false,talk
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
 if(e.key==='Escape'){e.preventDefault();if(S.drawer&&!e.shiftKey)closeDrawer();else clearScreen();return}
 if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
 const k=e.key.toLowerCase()
 if(k==='h'&&S.phase==='on'){setHeld(!desk.held);return}
 if(k==='l'&&prefs.ptt&&S.phase==='on'){talking=true;clearTimeout(talk);if(desk.held)setHeld(false);return}
 if(S.drawer)return
 if(e.key==='/'){e.preventDefault();$('query').focus();$('query').select()}
 if(k==='s'&&desk.pinned){e.preventDefault();sendCandidate(desk.pinned.id)}
 // Arrow keys move inside a focused tab list or button group. Everywhere else they step through verses.
 if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&!e.target.closest('[data-arrows]')){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
 if(e.key==='Enter'&&!e.target.closest('button,a')){e.preventDefault();go()}
})
document.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='l'&&talking){talking=false;talk=setTimeout(()=>{if(!talking&&prefs.ptt&&S.phase==='on')setHeld(true)},1600)}})
document.addEventListener('click',e=>{if(e.detail>0)e.target.closest?.('button')?.blur()})

// ---- Panels. They never cover the control bar, so Clear is always one click away.
export function openDrawer(id){
 S.drawer=id;if(id==='connections')devices().catch(()=>{});if(id==='record')openRecord()
 if(id==='import'){S.importMsg='';$('customRef').value=S.staged.key;$('passage').value='';$('file').value=''}
 emit()
}
export function closeDrawer(){S.drawer=null;emit()}
export const toggleDrawer=id=>S.drawer===id?closeDrawer():openDrawer(id)

// ---- Translations
export async function switchTo(code,key){
 if(S.loading)return
 S.loading=true;emit()
 try{
   const rows=['NLT','MSG'].includes(code)?await imported(code):await (await fetch('/'+code+'.json')).json()
   if(!rows){$('edition').value=code;openDrawer('import');return}
   S.book=new Scripture(rows);S.version=code;S.words=code!=='LUG'?S.book:S.english||=new Scripture(await (await fetch('/KJV.json')).json()) // speech is recognized in English
   ;remember('version',code)
   desk.retranslate();verifier.cancel();relisten();S.suggested=[]
   // Keep the same reference. If this translation lacks it, say so and never swap in another verse.
   S.staged.page=0;select(key||'John 3:16',S.staged.list.length?S.staged.list:null,false);search()
 }catch(e){console.error(e);toast('Cannot open '+code+'. Check the local server and browser storage.')}
 finally{S.loading=false;const v=$('version');if(v)v.value=S.version;emit()}
}
export async function install(){
 const code=$('edition').value;S.importMsg='Saving…';emit()
 try{
   const file=$('file').files[0],raw=file?await file.text():$('customRef').value.trim()+'\t'+$('passage').value.replace(/\s+/g,' ').trim()
   const rows=merge(S.books,await imported(code),raw);await imported(code,rows)
   S.importMsg='';closeDrawer();S.has[code]=true
   await switchTo(code,file?S.staged.key:$('customRef').value.trim().replace(/–/g,'-'));toast(code+': '+Object.keys(rows).length+' passages available')
 }catch(e){S.importMsg=e.message;emit()}
}

// ---- Connections
export async function devices(){
 const found=await audio.devices(),order={feed:0,line:1,rehearsal:2,other:3}
 const note={feed:' (church feed)',line:'',rehearsal:' (rehearsal only)',other:' (not a church feed)'}
 S.devices=found.filter(d=>d.label).sort((a,b)=>order[kind(a.label)]-order[kind(b.label)]).map(d=>({id:d.deviceId,label:d.label+note[kind(d.label)]}))
 emit();return found
}
export function setDevice(id){remember('device',id);emit()}
export async function permit(){
 try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());S.permitMsg='';await devices()}
 catch{S.permitMsg='Chrome blocked access. Click the icon left of the address, allow the microphone, and also check System Settings › Privacy & Security › Microphone › Google Chrome.';emit()}
}
export function setChannel(v){audio.channel(v);desk.flush();relisten()}
export async function signalCheck(){
 if(check)return
 const running=S.phase==='on';if(!running&&!await start())return
 const armed=desk.armed;desk.setArmed(false);desk.flush();verifier.cancel()
 const c=check={text:'',live:'',better:''};relisten();S.checking=true;S.checkOut='Checking…';emit()
 let top=-90;const from=performance.now()
 while(performance.now()-from<10000&&check===c){await new Promise(r=>setTimeout(r,120));top=Math.max(top,audio.levels.peak);S.checkOut='Checking… '+Math.max(0,Math.ceil((10000-performance.now()+from)/1000))+' s, loudest '+top.toFixed(0)+' dBFS. “'+(c.text+' '+c.live).trim()+'”';emit()}
 if(check===c){
   if(desk.verifier&&top>-55){verifier.push({check:c,gen:0,audio:()=>audio.slice(from-300,12.5)});for(let i=0;i<30&&!c.better;i++)await new Promise(r=>setTimeout(r,100))}
   const words=[c.better,c.text+' '+c.live].map(x=>x.trim()).sort((a,b)=>b.length-a.length)[0]
   S.checkOut=top<-80?'No sound arrived in 10 seconds. Check the send from main OBS.':top<-45?'Only a very quiet signal arrived, '+top.toFixed(0)+' dBFS at its loudest.':'Sound is arriving, loudest '+top.toFixed(0)+' dBFS. '+(words?'Heard: “'+words+'”':'No English words were recognized.')
   check=null;desk.flush();if(running)relisten();else stop()
 }
 S.checking=false;emit();if(armed)toast('Auto-live was turned off for the check.')
}
export function confirmMain(){S.confirmed=S.confirmed?'':S.server.viewers.find(v=>v.role==='obs')?.id||'';emit()}

// ---- Own background
export async function addBackground(f){
 if(!f)return
 try{
   if(f.size>15e6)throw Error('That image is over 15 MB.')
   const img=await createImageBitmap(f).catch(()=>{throw Error('This file could not be read as an image.')})
   if(img.width<960||img.height<540)throw Error('Use an image at least 960 × 540.')
   const c=document.createElement('canvas');c.width=1920;c.height=1080;const s=Math.max(1920/img.width,1080/img.height)
   c.getContext('2d').drawImage(img,(1920-img.width*s)/2,(1080-img.height*s)/2,img.width*s,img.height*s)
   const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.86))
   const x=await (await fetch('/background',{method:'POST',headers:{'Content-Type':'image/jpeg','X-Controller':me},body:blob})).json()
   if(!x.ok)throw Error(x.error==='controller'?'Another studio tab is in control.':x.error)
   look.bg=x.bg;S.bgMsg='Added to the preview. Send a verse to show it.';setLook('theme','custom')
 }catch(err){S.bgMsg=err.message;emit()}
}
export function resetBackground(){S.bgMsg='Preview is back to Summit.';setLook('theme','summit')}

// ---- Settings
export function setHoldMs(ms){remember('holdMs',ms);desk.holdMs=ms;emit()}
export function setPtt(on){remember('ptt',on);if(S.phase==='on')setHeld(on);emit()}
const makeReader=()=>{read=reader(S.books,b=>limits[b],prefs.aliases||{})}
export function addAlias(input,book){
 const p=clean(input.value)
 if(!/^[a-z ]{3,55}$/.test(p)||/chapter|verse/.test(p)){input.setCustomValidity('Use at least three letters, without chapter or verse.');input.reportValidity();return}
 remember('aliases',{...prefs.aliases,[p]:book});input.value='';makeReader();emit()
}
export function removeAlias(p){const a={...prefs.aliases};delete a[p];remember('aliases',a);makeReader();emit()}

// ---- Service record. The server writes it, one file per day. Nothing leaves this Mac.
export async function openRecord(day){
 try{S.record=await (await fetch('/record'+(day?'?day='+day:''))).json()}catch{toast('Could not read the service log.')}
 emit()
}
/** One line per verse, however many parts it had. With a start time, lines carry the time into the stream. */
export function recordLines(rows,start){
 const out=[];for(const r of rows)if(out.at(-1)?.ref!==r.ref)out.push(r)
 const two=n=>String(n).padStart(2,'0'),from=start?new Date(rows[0]?.at||0).setHours(...start.split(':').map(Number),0,0):0
 return out.filter(r=>!start||r.at>=from).map(r=>{const d=new Date(r.at),s=Math.floor((r.at-from)/1000);return {...r,time:start?`${Math.floor(s/3600)}:${two(Math.floor(s/60)%60)}:${two(s%60)}`:`${two(d.getHours())}:${two(d.getMinutes())}`}})
}

export async function init(){
 try{
   ;[S.books,limits]=await Promise.all(['books','verses'].map(async n=>(await fetch('/'+n+'.json')).json()))
   parse=parser(S.books);makeReader()
   for(const code of ['NLT','MSG'])try{if(await imported(code))S.has[code]=true}catch{}
   S.instance=await (await fetch('/health')).json();document.title='VerseFlow, '+(S.instance.instance==='service'?'Scripture studio':'REHEARSAL studio')
   await ready({});beat(true)
   await switchTo(prefs.version||'KJV','John 3:16');if(!S.book)await switchTo('KJV','John 3:16')
   if(prefs.second)setSecond(prefs.second)
   if(prefs.luganda)setTimeout(()=>S.mine&&setLuganda(true),2500)
   setTimeout(think,1500)
   devices().catch(()=>{});preload().catch(()=>{})
 }catch(e){console.error(e);S.failed=true;emit()}
}
export const debug={desk,audio,verifier,get server(){return S.server},get staged(){return S.staged},get state(){return S},like}
