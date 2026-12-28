// Turns a Hugging Face Whisper large-v3 model into the compact q5_0 file whisper.cpp reads.
// node tests/convert-whisper.mjs modelFolder out.bin template.bin   (template: ggml-large-v3-turbo-q5_0.bin, same word list and sound filters)
import {openSync,readSync,writeSync,closeSync,readFileSync,readdirSync} from 'node:fs'
const [dir,out,tpl]=process.argv.slice(2),T=openSync(tpl);let at=0
const take=n=>{const b=Buffer.alloc(n);let k=0;while(k<n){const r=readSync(T,b,k,n-k,at+k);if(!r)throw Error('template ended');k+=r}at+=n;return b},i32=()=>take(4).readInt32LE()
const magic=take(4),hp=Array.from({length:11},i32);if(magic.readUInt32LE()!==0x67676d6c||hp[0]!==51866||hp[9]!==128)throw Error('unexpected template')
const a=at,m=i32(),f=i32();take(m*f*4);const words=i32(),list=[];for(let i=0;i<words;i++)list.push(take(i32()).toString('latin1'));const b=at;at=a;const middle=take(b-a)
const SIZE={0:n=>n*4,1:n=>n*2,6:n=>n/32*22},shape={}
try{for(;;){const nd=i32(),ln=i32(),ty=i32(),ne=Array.from({length:nd},i32),name=take(ln).toString();shape[name]={ty,ne};at+=SIZE[ty](ne.reduce((x,y)=>x*y,1))}}catch(e){if(!/ended/.test(e.message))throw e}
console.log('template tensors',Object.keys(shape).length,'words',words,'header',hp.join())
const cfg=JSON.parse(readFileSync(dir+'/config.json')),vocab=JSON.parse(readFileSync(dir+'/vocab.json'))
// The same word list, or the numbers would mean different words.
const uni=(()=>{const bs=[];for(const [x,y] of [[33,126],[161,172],[174,255]])for(let i=x;i<=y;i++)bs.push(i);const cs=[...bs];let n=0;for(let i=0;i<256;i++)if(!bs.includes(i)){bs.push(i);cs.push(256+n++)}return new Map(cs.map((c,i)=>[String.fromCodePoint(c),bs[i]]))})()
let differ=0;for(const [w,i] of Object.entries(vocab)){if(i>=words||i>=50257)continue;if(String.fromCharCode(...[...w].map(c=>uni.get(c)))!==list[i])differ++}
if(differ)throw Error(differ+' words differ from the template');console.log('word list matches')
const map=k=>{k=k.replace(/^model\./,'');const p=k.split('.')[0];return k.replace(`${p}.embed_positions.weight`,`${p}.positional_embedding`).replace('embed_tokens','token_embedding').replace('.layers.','.blocks.').replace('encoder_attn_layer_norm','cross_attn_ln').replace('self_attn_layer_norm','attn_ln').replace('final_layer_norm','mlp_ln').replace(/self_attn\.(\w)/,'attn.$1').replace('encoder_attn.','cross_attn.').replace('k_proj','key').replace('q_proj','query').replace('v_proj','value').replace('out_proj','out').replace('.fc1.','.mlp.0.').replace('.fc2.','.mlp.2.').replace(/^encoder\.layer_norm/,'encoder.ln_post').replace(/^decoder\.layer_norm/,'decoder.ln')}
const half=new Float32Array(1),bits=new Uint32Array(half.buffer),f16=x=>{half[0]=x;const v=bits[0],s=v>>>16&0x8000,e=(v>>>23&255)-112,q=v&0x7fffff;if(e>=31)return s|0x7c00;if(e<=0){if(e<-10)return s;const g=(q|0x800000),sh=14-e;return s|((g+(1<<(sh-1)))>>>sh)}return s|((e<<10|q>>>13)+(q>>>12&1))}
function pack(x,ty){
 if(ty===0)return Buffer.from(x.buffer,x.byteOffset,x.byteLength)
 if(ty===1){const o=Buffer.alloc(x.length*2);for(let i=0;i<x.length;i++)o.writeUInt16LE(f16(x[i]),i*2);return o}
 const o=Buffer.alloc(x.length/32*22);for(let i=0,p=0;i<x.length;i+=32,p+=22){let top=0,max=0;for(let j=0;j<32;j++){const v=x[i+j],w=Math.abs(v);if(w>top){top=w;max=v}}
  const d=max/-16,id=d?1/d:0;o.writeUInt16LE(f16(d),p);let hi=0;for(let j=0;j<16;j++){const u=Math.min(31,Math.trunc(x[i+j]*id+16.5)),w=Math.min(31,Math.trunc(x[i+16+j]*id+16.5));o[p+6+j]=(u&15)|(w&15)<<4;hi|=(u>>4)<<j;hi|=(w>>4)<<(j+16)}o.writeUInt32LE(hi>>>0,p+2)}
 return o
}
hp[4]=cfg.encoder_layers;hp[8]=cfg.decoder_layers;const O=openSync(out,'w'),h=Buffer.alloc(44);hp.forEach((x,i)=>h.writeInt32LE(x,i*4));writeSync(O,magic);writeSync(O,h);writeSync(O,middle)
let done=0;const got=new Set(),t0=Date.now()
for(const file of readdirSync(dir).filter(x=>/^model.*\.safetensors$/.test(x)).sort()){
 const F=openSync(dir+'/'+file),n=Buffer.alloc(8);readSync(F,n,0,8,0);const len=Number(n.readBigUInt64LE()),j=Buffer.alloc(len);readSync(F,j,0,len,8);const head=JSON.parse(j);delete head.__metadata__
 for(const [k,t] of Object.entries(head)){
  if(k==='proj_out.weight')continue
  const name=map(k),s=shape[name]||shape[name.replace(/^decoder\.blocks\.\d+/,'decoder.blocks.0')];if(!s)throw Error('no place for '+k+' as '+name)
  const count=t.shape.reduce((x,y)=>x*y,1);if(t.dtype!=='F32'||count!==s.ne.reduce((x,y)=>x*y,1)||t.shape.length===2&&s.ty!==0&&(s.ne[0]!==t.shape[1]||s.ne[1]!==t.shape[0]))throw Error('shape of '+k)
  const raw=Buffer.from(new ArrayBuffer(count*4));let q=0;while(q<raw.length)q+=readSync(F,raw,q,Math.min(raw.length-q,1<<28),8+len+t.data_offsets[0]+q)
  const nb=Buffer.from(name),hd=Buffer.alloc(12+4*s.ne.length);[s.ne.length,nb.length,s.ty,...s.ne].forEach((x,i)=>hd.writeInt32LE(x,i*4));writeSync(O,hd);writeSync(O,nb);const d=pack(new Float32Array(raw.buffer),s.ty);let w=0;while(w<d.length)w+=writeSync(O,d,w);got.add(name);done++
 }closeSync(F)}
closeSync(O);const need=Object.keys(shape).filter(x=>!got.has(x));if(need.length)throw Error('missing '+need.slice(0,5));console.log('tensors',done,'of',hp[4]*15+hp[8]*24+8,'seconds',Math.round((Date.now()-t0)/1000))
