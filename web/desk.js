// The decision desk. Recognition goes in, candidates come out, and only commit() may publish.
// No timers and no DOM, so every race can be tested with a fake clock.
import {followUp} from './cite.js'
export const WHY={ready:'Both recognizers agree',assisted:'Assisted mode: you decide',hold:'Heard while a verse was being held',held:'Hold is on',
 inferred:'Follow-up verse, book and chapter not repeated',ambiguous:'Numbers could be read more than one way',conflict:'The two recognizers disagree',
 waiting:'Checking with the second recognizer',single:'Only one recognizer heard this',luganda:'Heard in Luganda: you decide',noverifier:'Second recognizer unavailable',input:'Audio input not ready',
 recent:'Already shown a moment ago',dialog:'A panel was open',unavailable:'Not in this translation',disarmed:'Auto-live is off'}
export class Desk {
 constructor({read,limit,lookup,now=()=>Date.now(),publish=()=>{},verify=()=>{},change=()=>{},holdMs=6000}){
   Object.assign(this,{read,limit,lookup,now,publish,verify,change,holdMs})
   Object.assign(this,{gen:1,armed:false,held:false,input:false,verifier:false,busy:false,holdUntil:0,live:null,pinned:null,next:null,utter:0,slots:new Map(),mentions:new Map(),shown:new Map(),queued:new Map(),previous:null,partial:'',serial:0,counts:{stale:0,repeats:0,auto:0}})
 }
 /** Everything heard before this point is void. */
 flush(){this.gen++;this.unsure=null;this.utter++;this.slots.clear();this.mentions.clear();this.previous=null;this.partial='';return this.gen}
 setArmed(on){this.armed=!!on&&this.verifier&&this.input&&!this.held;for(const m of this.mentions.values())m.review||='disarmed';this.change();return this.armed}
 setHeld(on){if(this.held===!!on)return;this.held=!!on;this.flush();this.change()}
 setInput(on){this.input=!!on;if(!on){this.armed=false;this.flush()}this.change()}
 setVerifier(on){this.verifier=!!on;if(!on)this.armed=false;this.change()}
 /** Operator cleared the screen. */
 clear(){this.flush();this.armed=false;this.live=null;this.holdUntil=0;this.shown.clear();this.queued.clear();this.change()}
 /** Translation changed: keep references, recheck that they exist. */
 retranslate(){this.flush();for(const m of [this.pinned,this.next])if(m)m.keys=this.lookup(m);this.change()}
 dismiss(id){if(this.pinned?.id===id){this.pinned=this.next;this.next=null}else if(this.next?.id===id)this.next=null;this.change()}
 hear({gen,text,final=false}){
   if(gen!==this.gen||this.held){this.counts.stale++;return false}
   const t=this.now(),cites=this.read(text);this.partial=text
   if(!cites.length){
     const f=followUp(text,this.previous&&t-this.previous.at<15000?this.previous:null,this.limit)
     if(f)cites.push({...f,complete:true,closed:final,explicit:true})
     else if(text.trim().split(' ').length>1&&final)this.previous=null // other speech came between
   }
   const seen=new Set()
   cites.forEach((c,n)=>{
     const id=this.utter+':'+n;seen.add(id)
     let s=this.slots.get(id)
     if(!c.complete){if(s){this.retract(s);this.slots.delete(id)}return}
     const sign=c.key+'-'+(c.end||'')
     if(!s||s.sign!==sign){
       if(s&&s.key!==c.key)this.retract(s)
       const keep=s&&s.key===c.key
       this.slots.set(id,s={id,key:c.key,sign,cite:c,since:t,first:keep?s.first:t,mention:keep?s.mention:null})
     }
     s.cite=c;if(c.closed&&!s.closedAt)s.closedAt=t
     if(!c.closed)s.closedAt=0
     s.final=final
     this.settle(s,t)
   })
   for(const [id,s] of this.slots)if(id.startsWith(this.utter+':')&&!seen.has(id)){this.retract(s);this.slots.delete(id)}
   if(final){
     const last=cites.at(-1)
     if(last)this.previous=last.complete&&!last.tail&&!last.ambiguous?{book:last.book,chapter:last.chapter,at:t}:null
     this.utter++;this.partial=''
     for(const s of this.slots.values())s.done=true
   }
   this.change();return true
 }
 /** The recognizer changed its mind before this was used: "verse one" became "verse seventeen". */
 retract(s){const m=s.mention;if(!m)return;m.vosk=false;if(!m.checked){this.mentions.delete(m.key);if(this.pinned===m){this.pinned=this.next;this.next=null}if(this.next===m)this.next=null}else m.review||='conflict'}
 settle(s,t){
   if(s.mention){s.mention.end=s.cite.end;if(s.cite.end)s.mention.keys=this.lookup(s.cite);return}
   const quiet=t-s.since
   if(s.final||(s.closedAt&&quiet>=200)||quiet>=(s.cite.grows?600:300))s.mention=this.offer(s.cite,'speech',s.first)
 }
 /** Call about ten times a second. It settles references; it never publishes queued ones. */
 tick(){
   const t=this.now()
   if(this.held)return
   for(const s of this.slots.values())if(!s.mention&&!s.done)this.settle(s,t)
   for(const [k,m] of this.mentions)if(t-m.at>20000)this.mentions.delete(k)
   for(const m of this.mentions.values())if(m.vosk&&!m.checked&&!m.asked&&m.tries<3&&t>=m.retry){m.asked=true;m.tries++;this.verify({gen:this.gen,id:m.id,key:m.key,from:m.first})}
   if(this.pinned&&!this.pinned.sent&&t-this.pinned.at>90000&&this.next){this.pinned=this.next;this.next=null;this.change()}
 }
 offer(c,source,first=this.now()){
   const t=this.now();let m=this.mentions.get(c.key)
   if(!m||t-m.at>12000){
     m={id:++this.serial,key:c.key,book:c.book,chapter:c.chapter,verse:c.verse,end:c.end,keys:this.lookup(c),at:t,first,vosk:false,checked:null,asked:false,tries:0,retry:t,review:null}
     this.mentions.set(c.key,m)
     if(c.inferred)m.review='inferred'
     else if(c.ambiguous)m.review='ambiguous'
     else if(!m.keys.length)m.review='unavailable'
     else if(this.busy)m.review='dialog'
     else if(t<this.holdUntil&&c.key!==this.live)m.review='hold'
     else if(this.shown.get(c.key)>t-60000||this.queued.get(c.key)>t-30000)m.review='recent'
     if(m.review==='hold')this.queued.set(c.key,t)
     if(!this.armed)m.review||='disarmed'
     m.source=source
   }
   if(source==='speech')m.vosk=true
   if(c.end){m.end=c.end;m.keys=this.lookup(c)}
   if(c.key===this.live){this.counts.repeats++;m.repeat=true;m.review||='recent'}
   else this.place(m)
   this.judge(m);return m
 }
 place(m){
   if(this.pinned?.key===m.key){if(this.pinned!==m){m.pinnedAt=this.pinned.pinnedAt;this.pinned=m}return}
   if(this.next?.key===m.key){this.next=m;return}
   m.pinnedAt=this.now()
   if(!this.pinned)this.pinned=m
   else if(m.vosk||!this.next)this.next=m
 }
 /** The second recognizer's reading of the same few seconds. */
 verified({gen,id,text,failed,open,source='verifier'}){
   if(gen!==this.gen||this.held){this.counts.stale++;return}
   const m=id&&[...this.mentions.values()].find(x=>x.id===id),t=this.now()
   if(id&&!m){this.counts.stale++;return} // asked about a reading that has since been withdrawn
   if(m)m.asked=false
   if(failed){if(m){m.retry=t+500;if(m.tries>=3)m.review||='single'}this.change();return}
   const cites=this.read(text),full=cites.filter(c=>c.complete)
   if(m){
     if(full.some(c=>c.key===m.key&&!c.ambiguous||c.compact&&(c.key===m.key||c.others?.includes(m.key)))){m.checked='agree';m.heard=text}
     else if(full.length||cites.some(c=>c.invalid)){
       if(m.tries<2)m.retry=t+600
       else{m.checked='conflict';m.review||='conflict'}
     }else if(m.tries>=3){m.checked='none';m.review||='single'}
     else m.retry=t+600
     this.judge(m)
   }
   // A sweep can cut someone off: "verse thirty" of "verse thirty one". Such an ending must be heard twice.
   const again=this.unsure||new Map();if(open)this.unsure=new Map()
   for(const c of full)if(!c.ambiguous&&!c.compact&&!this.mentions.has(c.key)){
     if(open&&!c.closed&&!(again.get(c.key)>t-6000)){this.unsure.set(c.key,t);continue}
     this.offer(c,source)
   }
   this.change()
 }
 judge(m){
   if(m.sent||m.repeat)return
   if(!m.review){
     if(!this.input)m.review='input'
     else if(!this.verifier)m.review='noverifier'
     else if(this.held)m.review='held'
   }
   if(m.review||!this.armed||this.busy)return
   if(m.vosk&&m.checked==='agree'&&m.keys.length){
     if(this.now()<this.holdUntil){m.review='hold';this.queued.set(m.key,this.now());return}
     this.counts.auto++;this.commit(m,'auto')
   }
 }
 why(m){if(m.source==='luganda'&&!m.vosk&&(!m.review||m.review==='disarmed'))return 'luganda';return m.review==='disarmed'?(m.checked==='agree'?'ready':m.checked==='conflict'?'conflict':m.checked==='none'||!m.vosk?'single':this.verifier?'waiting':'noverifier'):m.review||(m.checked==='agree'?'ready':!m.vosk?'single':'waiting')}
 commit(m,reason){
   if(!m||m.sent||!m.keys.length)return false
   m.sent=true;if(this.pinned===m){this.pinned=this.next;this.next=null}else if(this.next===m)this.next=null
   this.publish(m,reason);return true
 }
 /** Called for every confirmed publication, automatic or manual. */
 published(key){
   const t=this.now();if(key!==this.live)this.holdUntil=t+this.holdMs
   this.live=key;this.shown.set(key,t);this.queued.delete(key)
   for(const m of this.mentions.values())if(m.key!==key&&!m.sent&&!m.review){m.review='hold';this.queued.set(m.key,t)}
   if(this.pinned?.key===key){this.pinned=this.next;this.next=null}else if(this.next?.key===key)this.next=null
   this.change()
 }
}
