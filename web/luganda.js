// Turns a spoken Luganda reference into the English form the citation reader already understands.
// "Yokaana essuula ey’okusatu, olunyiriri olw’ekkumi n’omukaaga" becomes "John chapter 3 verse 16".
const names={Genesis:'olubereberye',Exodus:'okuva',Leviticus:'ebyabaleevi|abaleevi',Numbers:'okubala',Deuteronomy:'ekyamateeka olwokubiri|ekyamateeka',Joshua:'yoswa',Judges:'ekyabalamuzi|abalamuzi|balamuzi',Ruth:'luusi',Samuel:'samwiri',Kings:'bassekabaka|kings',Chronicles:'ebyomumirembe',Ezra:'ezera',Nehemiah:'nekkemiya|nekemiya',Esther:'eseza',Job:'yobu',Psalms:'zabbuli|zaburi',Proverbs:'engero',Ecclesiastes:'omubuulizi',"Song of Solomon":'oluyimba',Isaiah:'isaaya',Jeremiah:'yeremiya',Lamentations:'okukungubaga',Ezekiel:'ezeekyeri|ezeekeri',Daniel:'danyeri',Hosea:'koseya',Joel:'yoweeri',Amos:'amosi',Obadiah:'obadiya',Jonah:'yona',Micah:'mikka',Nahum:'nakkumu',Habakkuk:'kaabakuuku',Zephaniah:'zeffaniya',Haggai:'kaggayi',Zechariah:'zekkaliya',Malachi:'malaki',Matthew:'matayo',Mark:'makko',Luke:'lukka',John:'yokaana|yowaana',Acts:'ebikolwa abatume|ebikolwa byabatume|ebikolwa',Romans:'abaruumi|baruumi',Corinthians:'abakkolinso|bakkolinso',Galatians:'abaggalatiya|baggalatiya',Ephesians:'abaefeso|abeefeso|baefeso',Philippians:'abafiripi|bafiripi',Colossians:'abakkolosaayi|bakkolosaayi',Thessalonians:'basessaloniika|abasessaloniika',Timothy:'timoseewo',Titus:'tito',Philemon:'firemooni',Hebrews:'abaebbulaniya|abebbulaniya|baebbulaniya',James:'yakobo',Peter:'peetero',Jude:'yuda',Revelation:'okubikkulirwa|kubikkulirwa'}
const parts=new Set(['Samuel','Kings','Chronicles','Corinthians','Thessalonians','Timothy','Peter'])
// Spelling varies most in doubled letters, so they are ignored.
const flat=w=>w.replace(/(.)\1+/g,'$1')
const books=[];for(const [book,list] of Object.entries(names))for(const n of list.split('|'))books.push({book,words:n.split(' ').map(flat)})
books.sort((a,b)=>b.words.length-a.words.length)
const near=(a,b)=>{ // one letter wrong, missing or extra, in longer names only
 if(a===b)return true
 if(b.length<6||Math.abs(a.length-b.length)>1)return false
 let i=0;while(i<a.length&&a[i]===b[i])i++
 let j=0;while(j<a.length-i&&j<b.length-i&&a[a.length-1-j]===b[b.length-1-j])j++
 return Math.max(a.length,b.length)-i-j<=1
}
const tokens=t=>t.toLowerCase().replace(/[’ʼ‘`´]/g,"'").replace(/(\d)\s*:\s*(\d)/g,'$1 olunyiriri $2').replace(/\bn'/g,'na ').replace(/\b[a-z]{1,4}'/g,'').replace(/[^a-z0-9ŋ ]+/g,' ').split(/\s+/).filter(Boolean).map(w=>/^\d+$/.test(w)?w:flat(w))
/** One number word: its value and its place, 100, 10 or 1. */
function number(w,tens){
 if(/^\d{1,3}$/.test(w))return [+w,0]
 if(/kikumi$/.test(w))return [100,100]
 if(tens||/^(?:olw|ey|ogw|eky|ow)?(?:abiri|asatu|ana|atano)$/.test(w)){const x=w.match(/(abiri|asatu|ana|atano)$/);if(x)return [{abiri:20,asatu:30,ana:40,atano:50}[x[1]],10]}
 if(/nkaga$/.test(w))return [60,10]
 if(/nsanvu$/.test(w))return [70,10]
 if(/kinana$/.test(w))return [80,10]
 if(/kyenda$/.test(w))return [90,10]
 if(/kumi$/.test(w)&&!/makumi$/.test(w))return [10,10]
 const x=w.match(/(musanvu|mukaga|munana|mwenda|tano|satu|biri|kuna|nya|ena|mu|soka|bereberye)$/)
 if(!x||x[1]==='mu'&&!/^(?:e|lu|olu|olwo|ki|eki|o|gu|ka)mu$/.test(w))return null
 return [{musanvu:7,mukaga:6,munana:8,mwenda:9,tano:5,satu:3,biri:2,kuna:4,nya:4,ena:4,mu:1,soka:1,bereberye:1}[x[1]],1]
}
function count(t,i){
 let total=0,place=1000,end=i
 for(let p=i;p<t.length;){
   let k=p;if(end>i&&['mu','na','ne'].includes(t[k]))k++
   else if(end>i&&!/^n[aeo]/.test(t[k]||''))break // "nomukaaga" written as one word
   let tens=false;if(/makumi$/.test(t[k])){tens=true;k++}
   const n=t[k]&&number(t[k],tens);if(!n||n[1]>=place&&n[1])break
   if(!n[1]){if(end>i)break;return [n[0],k+1]}
   total+=n[0];place=n[1];p=end=k+1
   if(place===1)break
 }
 // A number word left over means part of the number was not understood. Better nothing than the wrong verse.
 return end>i&&!(t[end]&&number(t[end],false))?[total,end]:null
}
const chapter=w=>/sula$/.test(w||''),verse=w=>/nyiri(?:ri)?$/.test(w||'')
export function luganda(text){
 const t=tokens(text||''),out=[]
 for(let p=0;p<t.length;p++){
   const hit=books.find(b=>b.words.every((w,n)=>near(t[p+n]||'',w)));if(!hit)continue
   let i=p+hit.words.length,part=0
   if(parts.has(hit.book)||hit.book==='John'){
     const before=t[p-1]||'';if(/^[123]$/.test(before))part=+before
     // "Abakkolinso ekisooka": the number of the letter comes after its name, before the chapter.
     if(!part&&!chapter(t[i])&&!verse(t[i])){const n=count(t,i);if(n&&n[0]<=3&&(chapter(t[n[1]])||verse(t[n[1]]))){part=n[0];i=n[1]}}
     if(!part&&hit.book!=='John')continue
   }
   if(!chapter(t[i]))continue // many book names are also everyday words, so "essuula" must follow
   const c=count(t,i+1);if(!c)continue
   i=c[1];while(['ne','na','mu'].includes(t[i]))i++
   if(!verse(t[i]))continue
   const v=count(t,i+1);if(!v)continue
   let say=`${part?part+' ':''}${hit.book} chapter ${c[0]} verse ${v[0]}`;i=v[1]
   if(/^okutuka$/.test(t[i]||'')){let k=i+1;if(t[k]==='ku')k++;if(verse(t[k]))k++;const e=count(t,k);if(e&&e[0]>v[0]){say+=' to '+e[0];i=e[1]}}
   // Words after the number show that it was finished, not cut off.
   out.push(say+(i<t.length?' then':''));p=i-1
 }
 return out
}
