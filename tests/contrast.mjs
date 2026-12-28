// Contrast at the brightest 0.5%: worst case of white text against real rendered background pixels. node tests/contrast.mjs port [dir]
import {rig} from './lib.mjs'
const r=await rig(+process.argv[2]||8781,{verifier:false,size:[960,540]}),dir=process.argv[3]&&process.argv[3]!=='-'?process.argv[3]:'',[K,N]=(process.argv[4]||'0/1').split('/').map(Number);let bad=0,turn=0
try{
 const o=await r.tab('/output?role=test')
 for(const layout of ['full','lower'])for(const theme of ['summit','sunrise','lake','charcoal','navy','dawn','ocean','midnight','photo-daybreak','photo-hills','photo-stars','photo-evening','photo-harvest','photo-rays']){if(turn++%N!==K)continue
   const x=`import('/slide.js').then(async m=>{const d={text:'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',ref:'John 3:16',version:'KJV',theme:'${theme}',layout:'${layout}',font:'serif',align:'center',size:'m',margin:5,overlay:0};const p=m.compose(d);await m.ready(d);m.show(document.getElementById('screen'),{...d,text:p.pages[0],px:p.px,page:1,pages:1});const v=document.querySelector('#screen .verse').getBoundingClientRect(),c=document.querySelector('#screen .cite').getBoundingClientRect(),q={x:v.x,y:v.y,width:v.width,height:c.bottom-v.y};await new Promise(r=>setTimeout(r,120));return [q.x,q.y,q.width,q.height]})`
   const [X,Y,W,H]=await o.ev(x);if(dir&&(layout==='full'||theme==='charcoal'))await o.shot(`${dir}/${layout}-${theme}.png`)
   await o.ev(`document.querySelector('#screen .block').style.visibility='hidden'`);await new Promise(r=>setTimeout(r,80))
   const png=(await o.cmd('Page.captureScreenshot')).result.data
   const c=await o.ev(`(async()=>{const i=new Image();i.src='data:image/png;base64,${png}';await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const a=g.getImageData(${Math.floor(X)},${Math.floor(Y)},${Math.floor(W)},${Math.floor(H)}).data;const all=[];const f=v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4;for(let k=0;k<a.length;k+=16){const l=.2126*f(a[k])+.7152*f(a[k+1])+.0722*f(a[k+2]);all.push(l)}all.sort((a,b)=>a-b);return 1.05/(all[Math.floor(all.length*.995)]+.05)})()`)
   if(c<4.5)bad++;console.log(c<4.5?'FAIL':'PASS',layout.padEnd(6),theme.padEnd(14),c.toFixed(2)+':1')
 }
}catch(e){bad++;console.log(e)}finally{await r.done()}
process.exit(bad?1:0)
