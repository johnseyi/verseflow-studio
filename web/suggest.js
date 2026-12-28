// Keyword suggestions. Always for a person to confirm, never sent automatically.
import {clean} from './engine.js'
const weak=new Set('i the a an to unto and of that is be by was are for so in it his he him her on as at you we have this with from but what let us do up there or shall all will our your my says said say about please look turn chapter verse me who when then they their them just now which she can has had how been read bible book scripture not no if one amen lord god jesus man people come go one two three four five six seven eight nine ten twenty thirty forty fifty hundred first second third day year years number numbers'.split(' '))
export function suggest(bible,text,max=5){
 const words=clean(text).split(' ').slice(-24)
 const idf=w=>{const n=bible.words.get(w)?.length;return n?Math.log(bible.keys.length/n):0}
 const pool=new Map()
 for(const w of new Set(words))if(!weak.has(w)&&w.length>2)for(const i of bible.words.get(w)||[])pool.set(i,(pool.get(i)||0)+idf(w))
 const top=[...pool].sort((a,b)=>b[1]-a[1]).slice(0,900),out=[]
 for(const [i,info] of top){
   const line=bible.norm[i];let run=0,start=0,value=0
   for(let a=0;a<words.length;a++){
     let b=a+1;if(!line.includes(' '+words[a]+' '))continue
     while(b<words.length&&line.includes(' '+words.slice(a,b+1).join(' ')+' '))b++
     const len=b-a,score=words.slice(a,b).reduce((n,w)=>n+(weak.has(w)?.25:idf(w)),0)
     if(len>1&&score>value){value=score;run=len;start=a}
   }
   const strong=words.slice(start,start+run).filter(w=>!weak.has(w)).length
   // A real quotation has a run of its words. Chance overlaps do not.
   const hits=[...new Set(words)].filter(w=>!weak.has(w)&&line.includes(' '+w+' '))
   if(!((run>=4&&strong>=1)||(run>=3&&strong>=2)||(run>=2&&hits.length>=3&&info>14)))continue
   out.push({key:bible.keys[i],run,score:run*run*2+value*1.5+info-line.length/400,words:[...new Set([...words.slice(start,start+run),...hits])],phrase:words.slice(start,start+run).join(' ')})
 }
 return out.sort((a,b)=>b.score-a.score).slice(0,max)
}
