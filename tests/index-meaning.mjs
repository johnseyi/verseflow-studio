// Builds web/meaning-index.bin from the BSB, one row per verse, in the same browser engine the app uses. node tests/index-meaning.mjs [port]
import {readFileSync,writeFileSync} from 'node:fs'
import {rig} from './lib.mjs'
const W=new URL('../web/',import.meta.url).pathname,rows=JSON.parse(readFileSync(W+'BSB.json')),keys=Object.keys(rows),SIZE=384,PARTS=4,t0=Date.now()
export const load=`(async()=>{const m=window.M=await import('/meaning.js'),g=async(f,a)=>(await fetch('/'+f))[a]();window.E=await m.embedder({model:new Uint8Array(await g('meaning-model.onnx','arrayBuffer')),tokenizer:await g('meaning-tokenizer.json','json'),config:await g('meaning-tokenizer-config.json','json'),wasm:'/'});return true})()`
if(import.meta.url==='file://'+process.argv[1]){
 const r=await rig(+process.argv[2]||8867,{verifier:false}),out=new Int8Array(keys.length*SIZE),order=keys.map((k,i)=>i).sort((a,b)=>rows[keys[a]].length-rows[keys[b]].length)
 try{await Promise.all(Array.from({length:PARTS},async(_,n)=>{
  const s=await r.tab('/output');await s.ev(load);const mine=order.filter((x,i)=>i%PARTS===n)
  for(let p=0;p<mine.length;p+=320){const part=mine.slice(p,p+320)
   const b=await s.ev(`(async()=>{const t=${JSON.stringify(part.map(i=>'passage: '+rows[keys[i]]))},o=new Int8Array(t.length*${SIZE});for(let p=0;p<t.length;p+=16)(await E(t.slice(p,p+16))).forEach((v,n)=>v.forEach((y,k)=>o[(p+n)*${SIZE}+k]=Math.max(-127,Math.min(127,Math.round(y*M.SCALE)))));let s='';for(const x of new Uint8Array(o.buffer))s+=String.fromCharCode(x);return btoa(s)})()`)
   const v=new Int8Array(Uint8Array.from(Buffer.from(b,'base64')).buffer);part.forEach((i,k)=>out.set(v.subarray(k*SIZE,(k+1)*SIZE),i*SIZE))
   if(n===0&&p%1600===0)console.log(Math.round(100*p/mine.length)+'%',Math.round((Date.now()-t0)/1000)+' s')}}))
  writeFileSync(W+'meaning-index.bin',out);writeFileSync(W+'meaning-keys.json',JSON.stringify(keys));let clip=0;for(const x of out)if(Math.abs(x)===127)clip++;console.log('verses',keys.length,'seconds',Math.round((Date.now()-t0)/1000),'values at the limit',(100*clip/out.length).toFixed(2)+'%')
 }catch(e){console.log('FAILED',e.message.slice(0,300));process.exitCode=1}finally{await r.done()}
 process.exit()
}
