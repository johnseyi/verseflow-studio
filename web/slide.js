// One 1920 x 1080 canvas, scaled. Preview and OBS therefore break lines identically.
export const themes={summit:'Summit','photo-daybreak':'Daybreak','photo-hills':'Misty hills','photo-stars':'Starry night','photo-evening':'Evening lake','photo-harvest':'Harvest','photo-rays':'Sun rays',sunrise:'Sunrise',lake:'Still lake',charcoal:'Charcoal gold',navy:'Solid navy',dawn:'Dusk',ocean:'Ocean',midnight:'Midnight',clear:'Transparent',custom:'Your image'}
export const layouts={full:'Full screen',lower:'Lower third',text:'Text only'}
export const defaults={theme:'summit',layout:'full',font:'serif',align:'center',size:'m',overlay:0,margin:6}
const W=1920,H=1080,has=(o,k)=>Object.hasOwn(o,k)
// Darkening each background needs to keep white text at 4.5:1 or better.
export const floor={sunrise:42,lake:0,charcoal:0,navy:0,summit:28,dawn:45,ocean:30,midnight:0,clear:0,custom:62,'photo-daybreak':50,'photo-hills':45,'photo-stars':44,'photo-evening':50,'photo-harvest':56,'photo-rays':54}
const range={full:{s:78,m:96,l:116,min:58},lower:{s:46,m:54,l:62,min:42},text:{s:54,m:64,l:76,min:46}}
const clamp=(x,a,b,d)=>Number.isFinite(+x)&&x!=null?Math.min(b,Math.max(a,+x)):d
export function style(d){
 const layout=has(layouts,d.layout)?d.layout:'full';let theme=has(themes,d.theme)?d.theme:'midnight'
 if(theme==='custom'&&!/^[a-f0-9]{16}$/.test(d.bg||''))theme='midnight'
 if(layout==='text')theme='clear'
 return {theme,layout,font:d.font==='sans'?'sans':'serif',align:['left','center'].includes(d.align)?d.align:'center',size:['s','m','l'].includes(d.size)?d.size:'m',margin:clamp(d.margin,5,8,6),overlay:clamp(d.overlay,0,80,0),bg:d.bg}
}
function build(d,key){
 const s=style(d),c=document.createElement('div')
 c.className=`canvas ${s.layout} f-${s.font} a-${s.align}${s.theme==='clear'?' bare':''}${key?' key':''}`
 c.style.setProperty('--mx',s.margin/100*W+'px');c.style.setProperty('--my',s.margin/100*H+'px')
 const plate=document.createElement('div');plate.className='plate '+s.theme
 if(s.theme==='custom')plate.style.backgroundImage=`url(/bg-${s.bg}.jpg)`
 const shade=document.createElement('div');shade.className='shade'
 shade.style.opacity=s.theme==='clear'?s.overlay/100:Math.max(s.overlay,floor[s.theme])/100
 const block=document.createElement('div');block.className='block'
 const verse=document.createElement('div');verse.className='verse';verse.textContent=d.text
 // A second language sits under the first, smaller. Only a full slide has room for both.
 const second=d.text2&&s.layout==='full'?document.createElement('div'):null
 if(second){second.className='verse second';second.textContent=d.text2}
 const cite=document.createElement('div');cite.className='cite'
 const ref=document.createElement('b');ref.textContent=d.ref
 const ver=document.createElement('i');ver.textContent=d.version
 cite.append(ref,ver)
 if(second&&d.version2){const v=document.createElement('i');v.textContent=d.version2;cite.append(v)}
 if(d.pages>1){const p=document.createElement('u');p.textContent=`${d.page} / ${d.pages}`;cite.append(p)}
 block.append(verse,...(second?[second]:[]),cite)
 if(s.layout==='full')c.append(plate,shade,block)
 else{const box=document.createElement('div');box.className='box';box.append(plate,shade,block);c.append(box)}
 return {c,verse,second,cite,s}
}
let bench
function lab(){if(!bench){bench=document.createElement('div');bench.className='bench';bench.setAttribute('aria-hidden','true');document.body.append(bench)}return bench}
const SECOND=.76
const room=(s,cite)=>s.layout==='full'?H*(1-2*s.margin/100)-cite-54:s.layout==='lower'?238:300
/** Chooses a size, and splits long text at natural breaks before going below the readable minimum. */
export function compose(d){
 const {c,verse,second,cite,s}=build({...d,page:1,pages:9});lab().replaceChildren(c)
 const r=range[s.layout],max=second?Math.round(r[s.size]*.84):r[s.size],min=second?54:r.min
 const tidy=t=>t.replace(/\s+/g,' ').trim(),wide=e=>e.scrollWidth<=e.clientWidth+1
 const fits=([one,two],px)=>{
   verse.textContent=one;verse.style.fontSize=px+'px';if(!second)return verse.offsetHeight<=room(s,cite.offsetHeight)&&wide(verse)
   second.textContent=two;second.style.fontSize=px*SECOND+'px';return verse.offsetHeight+second.offsetHeight+32<=room(s,cite.offsetHeight)&&wide(verse)&&wide(second)}
 const best=(part,from)=>{for(let px=from;px>=min;px-=2)if(fits(part,px))return px;return 0}
 const cost=w=>/[.!?]["”’)]*$/.test(w)?0:/[;:]["”’)]*$/.test(w)?1:/[,—]["”’)]*$/.test(w)?2.5:7
 const split=(text,n)=>{
   const words=text.split(' '),out=[];let at=0
   for(let k=1;k<n;k++){
     const left=words.slice(at).join(' ').length,goal=left/(n-k+1);let len=0,pick=at+1,low=1e9
     for(let i=at;i<words.length-(n-k);i++){len+=words[i].length+1;const x=Math.abs(len-goal)/goal*9+cost(words[i]);if(x<low){low=x;pick=i+1}}
     out.push(words.slice(at,pick).join(' '));at=pick
   }
   out.push(words.slice(at).join(' '));return out
 }
 const text=tidy(d.text),other=second?tidy(d.text2):'';let pages=[text],others=[other],px=best([text,other],max)
 if(!px){
   for(let n=2;n<=12&&!px;n++){
     pages=split(text,n);others=second?split(other,n):[]
     px=Math.min(...pages.map((p,i)=>best([p,others[i]],max)))
   }
   px||=min
 }
 lab().replaceChildren();return {pages,px,...(second?{others}:{})}
}
/** Preload anything the slide needs, so it never appears half drawn. */
export async function ready(d){
 await Promise.all([document.fonts.load('600 40px Inter'),document.fonts.load('400 40px Inter'),document.fonts.load('400 40px "Source Serif 4"'),document.fonts.load('400 40px "Source Serif 4"','ŋ')]).catch(()=>{})
 const t=d&&style(d).theme,file=t==='custom'?`/bg-${d.bg}.jpg`:t?.startsWith('photo-')?`/${t}.jpg`:''
 if(file){const i=new Image();i.src=file;await i.decode().catch(()=>{})}
}
export function show(stage,d,key=false){
 stage.style.background=key?'#00b140':''
 if(!d){stage.replaceChildren();return}
 const {c,verse,second}=build(d,key),px=clamp(d.px,30,130,60);verse.style.fontSize=px+'px'
 if(second)second.style.fontSize=px*SECOND+'px'
 stage.replaceChildren(c);scale(stage)
}
function scale(stage){const c=stage.firstElementChild;if(c&&stage.clientWidth)c.style.transform=`translate(-50%,-50%) scale(${Math.min(stage.clientWidth/W,stage.clientHeight/H)})`}
const watch=new ResizeObserver(list=>list.forEach(e=>scale(e.target)))
document.querySelectorAll('.stage').forEach(x=>watch.observe(x))
/** For stages that are added after this file loads. */
export const follow=stage=>{watch.observe(stage);return()=>watch.unobserve(stage)}
