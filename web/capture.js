// Real 16 kHz mono from any input rate: downmix once, low-pass, then resample. No playback.
const HALF=24,PHASES=128
class Capture extends AudioWorkletProcessor {
 constructor(){
   super()
   this.ratio=sampleRate/16000
   const cut=Math.min(1,16000/sampleRate)*.92,span=this.span=Math.ceil(HALF*Math.max(1,this.ratio))
   // Windowed-sinc table, one row per fractional position.
   this.taps=2*span;this.table=new Float32Array((PHASES+1)*this.taps)
   for(let p=0;p<=PHASES;p++){
     let sum=0;const row=p*this.taps
     for(let k=0;k<this.taps;k++){
       const x=k-span+1-p/PHASES,w=Math.abs(x)<span?.42+.5*Math.cos(Math.PI*x/span)+.08*Math.cos(2*Math.PI*x/span):0
       const h=(x===0?cut:Math.sin(Math.PI*cut*x)/(Math.PI*x))*w
       this.table[row+k]=h;sum+=h
     }
     for(let k=0;k<this.taps;k++)this.table[row+k]/=sum
   }
   this.size=8192;this.hist=new Float32Array(this.size);this.wrote=0;this.pos=this.span
   this.out=new Float32Array(1600);this.n=0;this.channel='mix';this.zero()
   this.port.onmessage=({data})=>{if(data.channel)this.channel=data.channel}
 }
 zero(){this.sum=0;this.count=0;this.peak=0;this.clip=0;this.mid=0;this.side=0}
 process([input]){
   const L=input[0];if(!L)return true
   const R=input[1],mask=this.size-1
   for(let i=0;i<L.length;i++){
     const l=L[i],r=R?R[i]:l,m=(l+r)/2,x=this.channel==='left'?l:this.channel==='right'?r:m
     this.hist[this.wrote++&mask]=x
     const a=Math.max(Math.abs(l),Math.abs(r));if(a>this.peak)this.peak=a;if(a>=.999)this.clip++
     this.sum+=x*x;this.count++;this.mid+=m*m;this.side+=(l-r)*(l-r)/4
   }
   while(this.pos+this.span<this.wrote){
     const whole=Math.floor(this.pos),row=Math.round((this.pos-whole)*PHASES)*this.taps;let v=0
     for(let k=0;k<this.taps;k++)v+=this.hist[(whole-this.span+1+k)&mask]*this.table[row+k]
     this.out[this.n++]=v;this.pos+=this.ratio
     if(this.n===1600){
       const audio=this.out;this.out=new Float32Array(1600);this.n=0
       this.port.postMessage({audio,rms:Math.sqrt(this.sum/this.count),peak:this.peak,clip:this.clip,mid:this.mid,side:this.side,channels:input.length},[audio.buffer])
       this.zero()
     }
   }
   return true
 }
}
registerProcessor('capture',Capture)
