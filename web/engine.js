// Canonical keys retain the translation's chapter and verse numbering.
export const clean = s=>s.toLowerCase().replace(/['’ʼ]/g,'').replace(/ŋ/g,'ng').replace(/[^a-z0-9]+/g,' ').trim()
const nums='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const numbers=new Map(nums.map((n,i)=>[n,i]))
;['thirty','forty','fifty','sixty','seventy','eighty','ninety'].forEach((n,i)=>numbers.set(n,30+10*i))
for(const [w,n] of Object.entries({first:1,second:2,third:3,won:1,too:2,for:4,ate:8,oh:0}))numbers.set(w,n)
function number(tokens,start){
 let i=start
 const read=()=>/^\d+$/.test(tokens[i])?+tokens[i]:numbers.get(tokens[i])
 let n=read()
 if(n==null)return [null,start]
 i++
 let offset=0
 if(n===1 && tokens[i]==='hundred'){
   i++
   if(tokens[i]==='and')i++
   offset=100;n=read()??0
   if(read()!=null)i++
 }
 if(n>=20 && n%10===0 && read()>0 && read()<10){n+=read();i++}
 return [n+offset,i]
}
const verseMarkers=['verse','verses','vs','v','vers','reverse','verge']
export function parser(books){
 let aliases=new Map()
 books.forEach(name=>{
   const k=clean(name)
   aliases.set(k,name)
   const short=k.replace(/[a-z]{3,}/,x=>x.slice(0,3))
   if(!aliases.has(short) && !short.includes(' of '))aliases.set(short,name)
   if(/^[123] /.test(k)){
     for(let prefix of [nums[+k[0]],['','first','second','third'][+k[0]]])aliases.set(prefix+k.slice(1),name)
   }
 })
 for(const [k,n] of Object.entries({psalm:'Psalms',ps:'Psalms',psa:'Psalms',proverb:'Proverbs','song of songs':'Song of Solomon',revelations:'Revelation',rom:'Romans',jn:'John',jhn:'John',mt:'Matthew',mk:'Mark',lk:'Luke',phil:'Philippians',phm:'Philemon','1 jn':'1 John','2 jn':'2 John','3 jn':'3 John','1 thess':'1 Thessalonians','2 thess':'2 Thessalonians','1 cor':'1 Corinthians','2 cor':'2 Corinthians'}))aliases.set(k,n)
 const single=['Jude','Philemon','2 John','3 John','Obadiah']
 return (input,voice=false,context=null)=>{
   let t=clean(input.replace(/[-–—]/g,' through ').replace(/(\d)([A-Za-z])/g,'$1 $2').replace(/([A-Za-z])(\d)/g,'$1 $2').replace(/:/g,' verse ')).split(' ')
   if(voice){
     if(t.includes('chapter')||t.includes('verse')){
       t=t.map(x=>({philippines:'philippians',phillipians:'philippians',zachariah:'zechariah'})[x]||x)
     }
     t=t.map(x=>({salm:'psalm',sams:'psalms',sums:'psalms',isiah:'isaiah',jon:'john'})[x]||x)
   }
   let found=null
   for(let pos=0;pos<t.length;pos++){
     let i=pos,book
     for(let len=Math.min(3,t.length-pos);len>0;len--){
       let name=t.slice(pos,pos+len).join(' ')
       if(aliases.has(name) && (!voice || name.length>=3 && (name===aliases.get(name).toLowerCase() || name.length>3 || name==='jon'))){
         book=aliases.get(name);i+=len;break
       }
     }
     let chapter,verse,end,marker=false
     if(!book && context && (i===0 || (i===1 && t[0]==='and')) && ['verse','verses'].includes(t[i])){
       book=context.book;chapter=context.chapter
     }else if(book){
       pos=i-1
       if(['chapter','chapters','chap','ch'].includes(t[i]))i++
       if(single.includes(book) && verseMarkers.includes(t[i]))chapter=1
       else {
         if(voice && ['for','won','ate','too'].includes(t[i]) && !verseMarkers.includes(t[i+1]))continue
         ;[chapter,i]=number(t,i)
       }
       if(chapter===null){
         if(!voice && i===t.length && pos===i-1)return {book}
         continue
       }
     }else continue
     if(voice && t[i]==='the' && t[i+1]==='first' && numbers.has(t[i+2]))i++
     if(voice && t[i]==='first' && numbers.has(t[i+1]))t[i]='verse'
     if(t[i]==='and' && verseMarkers.includes(t[i+1]))i++
     if(verseMarkers.includes(t[i])){
       marker=true;i++
       if(t[i]==='number')i++
     }
     if(t[i]==='to' && marker)t[i]='two'
     if(!(voice && !marker && ['for','too','won','ate'].includes(t[i])))[verse,i]=number(t,i)
     if(single.includes(book) && !marker && verse==null){verse=chapter;chapter=1}
     if(marker && verse==null)continue
     if(verse!=null && ['through','to','until'].includes(t[i])){
       let p=i+1
       if(verseMarkers.includes(t[p]))p++
       ;[end,i]=number(t,p)
     }
     if(!voice && i!==t.length)continue
     found={book,chapter,verse,end}
     pos=i-1
   }
   return found
 }
}
export const keyOf=({book,chapter,verse})=>book+' '+chapter+':'+verse
export const splitKey=key=>{
 let [,book,c,v,end]=key.match(/^(.+) (\d+):(\d+)(?:[-–](\d+))?$/)||[]
 return {book,chapter:+c,verse:+v,end:end?+end:null}
}
const stop=new Set('i the a an to unto and of that is be by was are for so in it his he him her on as at you we have this with from but what let us do up there or shall all will our your my says said say about please look turn chapter verse me who when then they their them just now which she can has had how been read bible book scripture'.split(' '))
export class Scripture {
 constructor(rows){
   this.rows=rows
   this.keys=Object.keys(rows)
   this.words=new Map()
   this.chapters=new Map()
   this.groups=new Map()
   this.norm=[]
   this.keys.forEach((key,i)=>{
     let {book,chapter,verse,end}=splitKey(key)
     let ck=book+' '+chapter
     if(!this.chapters.has(ck))this.chapters.set(ck,[])
     this.chapters.get(ck).push(key)
     if(end)for(let n=verse;n<=end;n++)this.groups.set(keyOf({book,chapter,verse:n}),key)
     let text=clean(rows[key])
     this.norm.push(' '+text+' ')
     for(let word of new Set(text.split(' '))){
       if(!this.words.has(word))this.words.set(word,[])
       this.words.get(word).push(i)
     }
   })
 }
 resolve(r){
   if(!r?.book)return []
   if(r.chapter==null)return this.keys.filter(k=>k.startsWith(r.book+' '))
   let chapter=this.chapters.get(r.book+' '+r.chapter)||[]
   if(r.verse==null)return chapter
   let key=keyOf(r)
   if(!this.rows[key]&&!this.groups.has(key))return []
   if(r.end==null)return [this.groups.get(key)||key]
   if(r.end<r.verse || r.end>200)return []
   let keys=[]
   for(let i=r.verse;i<=r.end;i++){
     let k=keyOf({...r,verse:i})
     if(!this.rows[k]&&!this.groups.has(k))return []
     keys.push(this.groups.get(k)||k)
   }
   return [...new Set(keys)]
 }
 search(q,voice=false){
   let all=clean(q).split(' ').slice(-26)
   let terms=[...new Set(all.filter(w=>!stop.has(w) && w.length>1))]
   if(!terms.length && !voice)terms=[...new Set(all)]
   if(!terms.length)return []
   const scores=new Map(), phrase=' '+all.join(' ')+' '
   let valid=0
   for(let w of terms){
     let ids=this.words.get(w)
     if(!ids)continue
     valid++
     let weight=Math.log(2+this.keys.length/ids.length)
     for(let i of ids)scores.set(i,(scores.get(i)||0)+weight)
   }
   if(!valid)return []
   let ranked=[]
   for(let [i,score] of scores){
     let text=this.norm[i]
     let hits=terms.reduce((n,w)=>n+Number(text.includes(' '+w+' ')),0)
     if(!voice && hits<terms.length && terms.length<=4)continue
     if(voice && hits<Math.min(2,valid) && terms.length>2)continue
     if(text.includes(phrase))score+=100
     else for(let j=1;j<all.length;j++)if(text.includes(' '+all[j-1]+' '+all[j]+' '))score+=4
     ranked.push([i,score])
   }
   return ranked.sort((a,b)=>b[1]-a[1]).map(([i])=>this.keys[i])
 }
}
// Small second vocabulary for interpreting book names and numbers in explicit citations.
export function grammar(books){
 const names=books.map(b=>b.toLowerCase().replace(/^\d/,d=>['','first','second','third'][+d]))
 return JSON.stringify([...names,'psalm','song of songs','chapter','verse','verses','and','the','of','book','turn','please','to','let us','read','through','number','hundred',...nums,'thirty','forty','fifty','sixty','seventy','eighty','ninety','[unk]'])
}
// Match only final transcripts. A constrained decode alone can "hear" a
// citation in a sermon, so it needs evidence from the open vocabulary too.
export function spoken(text,alternate,parse,previous){
 let main=parse(text,true,previous)
 // Speech commonly renders "Psalm" as "song". Exclude chapters that
 // could be Song of Solomon, which has eight chapters.
 if(!main && /\bsong\b/.test(text) && /\bverses?\b/.test(text)){
   let psalm=parse(text.replace(/\bsong\b/,'psalm'),true)
   if(psalm?.book==='Psalms' && psalm.chapter>8 && psalm.chapter<=150)main=psalm
 }
 if(!main && previous && /^(?:and )?chapter /.test(text))main=parse(previous.book+' '+text,true)
 const alt=alternate?parse(alternate,true):null
 if(alt?.verse!=null && main?.verse==null){
   const name=alt.book.toLowerCase().replace(/^\d/,d=>['','first','second','third'][+d])
   const sameBook=(' '+text+' ').includes(' '+name+' ') || main?.book===alt.book
   const psalm=alt.book==='Psalms' && /\b(?:salm|psalm|psalms)\b/.test(text)
   if((sameBook||psalm) && /\bverses?\b/.test(text) && (main?.chapter==null || main.chapter===alt.chapter)){
     return alt
   }
 }
 return main
}
