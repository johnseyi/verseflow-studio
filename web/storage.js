import {splitKey} from './engine.js'
function connect(){
 return new Promise((ok,fail)=>{
   let req=indexedDB.open('verseflow',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('editions')
   req.onsuccess=()=>ok(req.result)
   req.onerror=()=>fail(req.error)
 })
}
export async function imported(code,rows){
 const db=await connect()
 return new Promise((ok,fail)=>{
   const tx=db.transaction('editions',rows?'readwrite':'readonly'),store=tx.objectStore('editions')
   let req=rows?store.put(rows,code):store.get(code)
   tx.oncomplete=()=>{db.close();ok(req.result)}
   tx.onabort=()=>{db.close();fail(tx.error)}
 })
}
export function merge(books,existing,raw){
 let pairs=[]
 if(raw.trim().startsWith('{'))pairs=Object.entries(JSON.parse(raw))
 else pairs=raw.trim().split(/\r?\n/).filter(x=>x.trim()).map(line=>line.split('\t'))
 if(!pairs.length)throw Error('Add some text first.')
 const result={...existing},order=new Map(),occupied=new Map()
 for(let [ref,text] of pairs){
   ref=ref.trim().replace(/–/g,'-')
   let {book,chapter,verse,end}=splitKey(ref)
   book=books.find(n=>n.toLowerCase()===book?.toLowerCase())||(/^psalm$/i.test(book)?'Psalms':'')
   if(!book||!(chapter>=1&&chapter<=150&&verse>=1&&verse<=176)||end!=null&&(end<verse||end>176)||typeof text!=='string'||!text.trim())throw Error('Check the reference and text at '+ref.slice(0,45)+'.')
   if(text.length>1600)throw Error('Split '+ref+' into smaller passages of at most 1,600 characters.')
   let k=book+' '+chapter+':'+verse+(end?'-'+end:'')
   result[k]=text.trim()
 }
 for(let k of Object.keys(result)){
   let {book,chapter,verse,end}=splitKey(k)
   let start=books.indexOf(book)*1e6+chapter*1000+verse
   order.set(k,start)
   for(let n=start;n<=start+(end||verse)-verse;n++){
    let prev=occupied.get(n)
    if(prev)throw Error('Overlapping passages: '+k+' and '+prev+'. Use distinct verse numbers.')
    occupied.set(n,k)
   }
 }
 return Object.fromEntries(Object.keys(result).sort((a,b)=>order.get(a)-order.get(b)).map(k=>[k,result[k]]))
}
