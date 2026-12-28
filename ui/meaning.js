// Finds verses that say the same thing in other words. Runs in its own thread, on this Mac only.
// The same file builds the verse index (tests/index-meaning.mjs), so both sides always match.
import * as ort from 'onnxruntime-web/wasm'
import {Tokenizer} from '@huggingface/tokenizers'
export const SIZE=384
export async function embedder({model,tokenizer,config,wasm,threads=1}){
 ort.env.wasm.numThreads=threads;if(wasm)ort.env.wasm.wasmPaths=wasm
 const tok=new Tokenizer(tokenizer,config),net=await ort.InferenceSession.create(model,{executionProviders:['wasm']})
 return async list=>{
   const rows=list.map(t=>tok.encode(t).ids.slice(0,160)),n=Math.max(...rows.map(r=>r.length)),shape=[rows.length,n]
   const ids=new BigInt64Array(rows.length*n).fill(1n),mask=new BigInt64Array(rows.length*n),type=new BigInt64Array(rows.length*n)
   rows.forEach((r,i)=>r.forEach((x,j)=>{ids[i*n+j]=BigInt(x);mask[i*n+j]=1n}))
   const feed={input_ids:new ort.Tensor('int64',ids,shape),attention_mask:new ort.Tensor('int64',mask,shape)}
   if(net.inputNames.includes('token_type_ids'))feed.token_type_ids=new ort.Tensor('int64',type,shape)
   const h=(await net.run(feed))[net.outputNames[0]].data
   return rows.map((r,i)=>{
     const v=new Float32Array(SIZE);for(let j=0;j<r.length;j++)for(let k=0;k<SIZE;k++)v[k]+=h[(i*n+j)*SIZE+k]
     let s=0;for(const x of v)s+=x*x;s=Math.sqrt(s);return v.map(x=>x/s)
   })
 }
}
/** index holds one row of whole numbers per verse. Returns the closest rows and their scores, 0 to 1. */
export function nearest(index,q,max=8){
 const top=[];for(let i=0,p=0;p<index.length;i++){let s=0;for(let k=0;k<SIZE;k++)s+=index[p++]*q[k]
   if(top.length<max||s>top.at(-1)[1]){top.push([i,s]);top.sort((a,b)=>b[1]-a[1]);if(top.length>max)top.pop()}}
 return top.map(([i,s])=>[i,s/SCALE])
}
export const SCALE=360
if(typeof WorkerGlobalScope!=='undefined'){
 const get=async(f,as)=>{const r=await fetch('/'+f);if(!r.ok)throw Error(f);return r[as]()}
 const setup=(async()=>{
   const [model,tokenizer,config,index,keys]=await Promise.all([get('meaning-model.onnx','arrayBuffer'),get('meaning-tokenizer.json','json'),get('meaning-tokenizer-config.json','json'),get('meaning-index.bin','arrayBuffer'),get('meaning-keys.json','json')])
   return {embed:await embedder({model:new Uint8Array(model),tokenizer,config,wasm:'/'}),index:new Int8Array(index),keys}
 })()
 setup.then(()=>postMessage({ready:true}),e=>postMessage({failed:e.message}))
 // Only the newest question matters. Anything it overtakes is dropped.
 let next=null,busy=false
 onmessage=async({data})=>{
   next=data;if(busy)return;busy=true
   try{const m=await setup;while(next){const q=next;next=null;const t=performance.now(),[v]=await m.embed(['query: '+q.text]);postMessage({id:q.id,found:nearest(m.index,v,q.max||8).map(([i,s])=>({key:m.keys[i],score:s})),ms:performance.now()-t})}}
   catch{}finally{busy=false}
 }
}
