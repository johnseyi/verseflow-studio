// Reads Bible citations out of running speech. Strict on purpose: it never supplies a missing part.
import {clean} from './engine.js'
const units='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const N=new Map(units.map((w,i)=>[w,i]))
;['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'].forEach((w,i)=>N.set(w,20+10*i))
// Heard for a number only right after "chapter" or "verse".
const homophone={for:4,fore:4,to:2,too:2,won:1,ate:8}
const ORD=['','first','second','third']
const SINGLE=new Set(['Jude','Philemon','2 John','3 John','Obadiah'])
// Everyday words. Without "chapter" or "verse" they need a person to confirm.
const COMMON=new Set(['Job','Numbers','Judges','Mark','Acts','Ruth'])
const V=new Set(['verse','verses','vs','v'])
const SOFTV=new Set(['vers','reverse','verge','first','versus','burst'])
const LINK=new Set(['and','from','the','in','at','reading','beginning','starting','with','number'])
const isNum=t=>t!=null&&(/^\d+$/.test(t)||N.has(t))
const val=t=>/^\d+$/.test(t)?+t:N.get(t)

export function bookNames(books){
 const map=new Map(),put=(k,name,soft)=>{if(!map.has(k))map.set(k,{name,soft})}
 for(const name of books){
   const k=clean(name);put(k,name,false)
   if(/^[123] /.test(k)){
     const n=+k[0],rest=k.slice(2)
     put(ORD[n]+' '+rest,name,false);put(n+['','st','nd','rd'][n]+' '+rest,name,false);put(units[n]+' '+rest,name,true)
   }else put(k+'s',name,true)
 }
 for(const [k,name,soft] of [['psalm','Psalms'],['psalms','Psalms'],['proverb','Proverbs'],['song of songs','Song of Solomon'],['songs of solomon','Song of Solomon'],['revelations','Revelation'],['salm','Psalms',1],['salms','Psalms',1],['sam','Psalms',1],['jon','John',1],['isiah','Isaiah',1],['zachariah','Zechariah',1],['philippines','Philippians',1],['phillipians','Philippians',1],['collisions','Colossians',1],['galations','Galatians',1],['corinthian',null]])if(name)map.set(k,{name,soft:!!soft})
 return map
}
// One spoken number starting at i. Returns every reading as [value,next].
function readings(t,i,hundreds){
 const out=[]
 if(!isNum(t[i]))return out
 const a=val(t[i])
 if(/^\d+$/.test(t[i]))return [[a,i+1]]
 if(t[i+1]==='hundred'&&a===1){
   let j=i+2
   if(t[j]==='and'&&isNum(t[j+1]))j++
   for(const [b,k] of readings(t,j,false))if(b<100&&!/^\d/.test(t[j]))out.push([100+b,k])
   out.push([100,i+2]);return out
 }
 if(a>=20&&a%10===0&&isNum(t[i+1])&&!/^\d/.test(t[i+1])&&val(t[i+1])>0&&val(t[i+1])<10)out.push([a+val(t[i+1]),i+2])
 out.push([a,i+1])
 if(hundreds&&a===1){ // "one nineteen", "one oh five", "one one nine"
   if((t[i+1]==='oh'||t[i+1]==='zero')&&isNum(t[i+2])&&val(t[i+2])<10)out.push([100+val(t[i+2]),i+3])
   else if(isNum(t[i+1])&&val(t[i+1])>=10)for(const [b,k] of readings(t,i+1,false))if(b<100)out.push([100+b,k])
   else if(isNum(t[i+1])&&isNum(t[i+2])&&val(t[i+1])<10&&val(t[i+2])<10)out.push([100+10*val(t[i+1])+val(t[i+2]),i+3])
 }
 return out
}
const grows=w=>/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|one|two|three|four|five|six|seven|eight|nine)$/.test(w)
// Written digits from the second recognizer: 3:16, 3.16, 3-16, 3:16-18, 1st John.
function tokens(text){
 return clean(text.toLowerCase()
  .replace(/(verses?\s+|\d\s*,\s*)(\d+)\s*[-–—]\s*(\d+)/g,'$1$2 through $3')
  .replace(/(\d+)\s*:\s*(\d+)\s*[-–—]\s*(\d+)/g,'$1 colon $2 through $3')
  .replace(/(\d+)\s*[:.]\s*(\d+)/g,'$1 colon $2').replace(/(\d+)\s*[-–—]\s*(\d+)/g,'$1 $2')
  .replace(/(\d)\s*(?:st|nd|rd|th)\b/g,'$1').replace(/\bv(\d)/g,'verse $1')).split(' ').filter(Boolean)
}
/** limit(book) returns [verses in chapter 1, ...]. Results are in spoken order. */
export function reader(books,limit,extra={}){
 const names=bookNames(books)
 for(const [k,name] of Object.entries(extra))names.set(clean(k),{name,soft:true,custom:true})
 const span=Math.max(...[...names.keys()].map(k=>k.split(' ').length))
 const max=(b,c)=>limit(b)?.[c-1]||0, good=(b,c,v)=>v>=1&&v<=max(b,c)
 return text=>{
   const t=tokens(text||''),found=[]
   for(let p=0;p<t.length;p++){
     let hit,i=p
     for(let n=Math.min(span,t.length-p);n>0;n--){const h=names.get(t.slice(p,p+n).join(' '));if(h&&(!h.custom||t[p+n]==='chapter')){hit=h;i=p+n;break}}
     if(!hit)continue
     const book=hit.name,r={book,chapter:null,verse:null,end:null,soft:hit.soft,explicit:false,ambiguous:false,at:p}
     if(t[i]==='gospel')i++
     let marked=false
     if(t[i]==='chapter'||t[i]==='chapters'){marked=true;i++}
     // The verse marker, allowing "chapter three, reading from verse sixteen".
     const marker=(j,after)=>{
       for(let k=j;k<=j+2;k++){
         if(V.has(t[k])||t[k]==='colon')return [k+1,false]
         if(after&&SOFTV.has(t[k])&&isNum(t[k+1]))return [k+1,true]
         if(!LINK.has(t[k]))return null
       }
       return null
     }
     const verseAt=(j,c)=>{
       if(t[j]==='number')j++
       let opts=readings(t,j,false),soft=false
       if(!opts.length&&t[j] in homophone){opts=[[homophone[t[j]],j+1]];soft=true}
       if(!opts.length)return null
       const [v,k]=opts[0]
       return {v,k,soft,last:t[k-1],run:isNum(t[k])}
     }
     const accept=(c,x,explicit)=>{
       r.chapter=c;r.verse=x.v;r.explicit=explicit;r.soft||=!!x.soft;r.ambiguous||=!!x.run
       r.invalid=!good(book,c,x.v);r.grows=grows(x.last);i=x.k
       let j=i,link=t[j]
       if(['through','to','until'].includes(link)||link==='and'){
         let k=j+1;if(V.has(t[k]))k++
         const e=readings(t,k,false)[0]
         if(e&&!names.has(t.slice(k,k+2).join(' '))&&e[0]>x.v&&good(book,c,e[0])&&(link!=='and'||e[0]===x.v+1)){r.end=e[0];r.grows=grows(t[e[1]-1]);i=e[1]}
       }
     }
     const first=marker(i,false)
     if(SINGLE.has(book)&&!marked&&(first||isNum(t[i]))&&!(isNum(t[i])&&isNum(t[i+1])&&val(t[i])===1)&&!(isNum(t[i])&&marker(i+1,true))){
       const x=verseAt(first?first[0]:i,1);if(x)accept(1,x,!!first)
     }else if(first){r.missing='chapter';i=first[0]} // "John chapter, verse sixteen" stays incomplete
     else{
       let opts=readings(t,i,book==='Psalms')
       if(!opts.length&&marked&&t[i] in homophone){opts=[[homophone[t[i]],i+1]];r.soft=true}
       if(!opts.length){r.missing='chapter';if(!marked){continue}}
       else{
         const spelled=opts.map(([c,k])=>({c,k,m:marker(k,true)})).filter(o=>o.m)
         if(spelled.length){
           const o=spelled.find(o=>max(book,o.c))||spelled[0],x=verseAt(o.m[0],o.c)
           r.chapter=o.c;r.soft||=o.m[1];i=o.m[0]
           if(x)accept(o.c,x,true);else r.missing='verse'
         }else{
           // Bare numbers: keep the readings that exist and use up the whole run of numbers.
           let stop=i;while(isNum(t[stop])||['hundred','oh'].includes(t[stop])||(t[stop]==='and'&&t[stop-1]==='hundred'&&isNum(t[stop+1])))stop++
           const whole=[],part=[]
           for(const [c,k] of opts){
             if(k===stop){if(max(book,c))whole.push({c,k});continue}
             for(const [v,e] of readings(t,k,book==='Psalms'&&c===119))if(good(book,c,v))(e===stop?whole:part).push({c,v,k:e})
           }
           if(/^\d{3,5}$/.test(t[i])&&stop===i+1&&!max(book,+t[i]))for(let cut=1;cut<t[i].length;cut++){ // "John 316"
             const c=+t[i].slice(0,cut),d=t[i].slice(cut);if(d[0]!=='0'&&good(book,c,+d)){whole.push({c,v:+d,k:stop});r.compact=true}
           }
           const pick=whole[0]||part[0]
           if(pick){
             r.others=[...whole,...part].slice(1).filter(o=>o.v).map(o=>`${book} ${o.c}:${o.v}`)
             if(pick.v){accept(pick.c,{v:pick.v,k:pick.k,last:t[pick.k-1]},false);r.ambiguous=whole.length!==1||r.compact&&whole.length>1}
             else{r.chapter=pick.c;r.grows=true;i=pick.k}
           }else{r.chapter=opts[0][0];r.invalid=true;i=stop}
         }
       }
     }
     if(r.explicit===false&&COMMON.has(book)&&!marked)r.ambiguous=true
     r.complete=r.chapter!=null&&r.verse!=null&&!r.invalid
     r.closed=i<t.length;r.tail=t.slice(i).join(' ')
     if(r.complete)r.key=`${book} ${r.chapter}:${r.verse}`
     found.push(r);p=Math.max(p,i-1)
   }
   return found
 }
}
/** "verse seventeen" at the very start of an utterance. Only ever offered for review. */
export function followUp(text,previous,limit){
 const t=tokens(text);let i=t[0]==='and'?1:0
 if(!previous||!V.has(t[i]))return null
 const o=readings(t,i+1,false)[0]
 if(!o||o[0]>(limit(previous.book)?.[previous.chapter-1]||0)||!o[0])return null
 return {book:previous.book,chapter:previous.chapter,verse:o[0],end:null,key:`${previous.book} ${previous.chapter}:${o[0]}`,inferred:true}
}
