// Audio in: one chosen device, honest levels, a short in-memory window and two recognizers.
let model
async function load(){
 if(model)return model
 if(!window.Vosk)await new Promise((ok,fail)=>{const s=document.createElement('script');s.src='/vosk.js';s.onload=ok;s.onerror=fail;document.head.append(s)})
 let timer
 model=await Promise.race([window.Vosk.createModel('/model.tar.gz',-1),new Promise((_,fail)=>timer=setTimeout(()=>fail(Error('Speech model timed out. Reload in Chrome.')),45000))])
 clearTimeout(timer);return model
}
export const preload=()=>load().then(()=>true)
export const db=x=>x>0?Math.max(-90,20*Math.log10(x)):-90
export const kind=label=>/blackhole/i.test(label)?'feed':/built-?in|macbook|imac/i.test(label)?'rehearsal':/teams|zoom|eshare|epson|parrot|aggregate/i.test(label)?'other':'line'
const RING=16000*14
export class Audio {
 constructor(){this.ring=new Float32Array(RING);this.total=0;this.active=false;this.info={};this.levels={rms:-90,peak:-90};this.reset()}
 reset(){this.lastSample=0;this.lastSound=0;this.zeroSince=0;this.quietSince=0;this.clippedAt=0;this.pending=0;this.wide=0;this.marks=[]}
 async devices(){return (await navigator.mediaDevices?.enumerateDevices()||[]).filter(d=>d.kind==='audioinput'&&d.deviceId&&!['default','communications'].includes(d.deviceId))}
 /** Never falls back: the exact device opens or this throws. */
 async start(device,{onText,onLevel,onLost}){
   if(!device)throw Object.assign(Error('Choose an audio input first.'),{name:'NoDevice'})
   const token=this.token={};this.reset()
   const dead=()=>this.token!==token
   try{
     const stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:device},channelCount:{ideal:2},echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
     if(dead()){stream.getTracks().forEach(t=>t.stop());return false}
     this.stream=stream;this.track=stream.getAudioTracks()[0]
     const got=this.track.getSettings()
     if(got.deviceId&&got.deviceId!==device)throw Object.assign(Error('A different input opened.'),{name:'WrongDevice'})
     // No output device at all where Chrome allows it, so nothing can leak into the mix.
     try{this.context=new AudioContext({sinkId:{type:'none'}})}catch{this.context=new AudioContext()}
     await this.context.resume()
     this.model=await load();if(dead())return false
     await this.context.audioWorklet.addModule('/capture.js');if(dead())return false
     this.onText=onText
     this.info={label:this.track.label,rate:this.context.sampleRate,deviceRate:got.sampleRate,channels:got.channelCount,processing:!!(got.echoCancellation||got.noiseSuppression||got.autoGainControl),silentSink:!!this.context.sinkId}
     const lost=why=>{if(!dead())onLost(why)}
     this.track.onended=()=>lost('Audio input disconnected.')
     this.track.onmute=()=>this.muted=setTimeout(()=>lost('Audio input stopped sending sound.'),1500)
     this.track.onunmute=()=>clearTimeout(this.muted)
     this.node=new AudioWorkletNode(this.context,'capture')
     this.node.port.onmessage=({data})=>{
       if(dead())return
       const now=performance.now(),a=data.audio
       for(let i=0;i<a.length;i++)this.ring[(this.total+i)%RING]=a[i]
       this.total+=a.length;this.marks.push([now,this.total]);if(this.marks.length>150)this.marks.shift()
       this.lastSample=now;this.levels={rms:db(data.rms),peak:db(data.peak)}
       if(data.peak>0)this.zeroSince=0;else this.zeroSince||=now
       if(this.levels.rms>-50){this.quietSince=0;this.lastSound=now}else this.quietSince||=now
       if(data.clip>2)this.clippedAt=now
       // A left/right choice is only meaningful when the two sides really differ.
       this.wide=data.channels>1&&data.mid+data.side>1e-3?this.wide*.98+.02*(data.side/(data.mid+data.side)):this.wide
       if(this.rec){this.pending++;this.rec.acceptWaveformFloat(a,16000)}
       onLevel(this.levels)
     }
     this.context.createMediaStreamSource(stream).connect(this.node);this.node.connect(this.context.destination)
     this.watch=setInterval(()=>{
       const now=performance.now()
       if(this.lastSample&&now-this.lastSample>4000)lost('No audio is arriving from this input.')
       if(this.pending>40&&!this.catchUp(now))lost('Speech recognition fell behind. Start listening again.')
     },500)
     this.active=true;return true
   }catch(e){if(!dead())this.stop();throw e}
 }
 /** The Mac was busy and about four seconds are waiting. Skip them and carry on. Three times in a minute is a real fault. */
 catchUp(now){
   this.behind=(this.behind||[]).filter(t=>now-t<60000)
   if(this.behind.length>=3||this.gen==null)return false
   this.behind.push(now);const since=this.since;this.listen(this.gen);this.since=since // the second recognizer may still hear the skipped part
   return true
 }
 /** New recognizer for a new generation, so text from before cannot arrive after. */
 listen(gen){
   this.rec?.remove();this.rec=null;this.pending=0;this.gen=gen
   if(gen==null||!this.model||!this.active)return
   this.since=this.total
   const rec=this.rec=new this.model.KaldiRecognizer(16000),mine=()=>this.rec===rec
   rec.on('partialresult',({result})=>{if(mine()){this.pending=Math.max(0,this.pending-1);if(result.partial)this.onText({gen,text:result.partial,final:false})}})
   rec.on('result',({result})=>{if(mine()){this.pending=Math.max(0,this.pending-1);if(result.text)this.onText({gen,text:result.text,final:true})}})
 }
 channel(c){this.node?.port.postMessage({channel:c})}
 get stereo(){return this.wide>.12}
 stop(){
   this.token=null;this.active=false;clearInterval(this.watch);clearTimeout(this.muted)
   this.rec?.remove();this.rec=null
   this.stream?.getTracks().forEach(t=>{t.onended=t.onmute=null;t.stop()})
   this.node?.disconnect();this.context?.close().catch(()=>{})
   this.stream=this.context=this.node=this.track=null;this.levels={rms:-90,peak:-90};this.ring.fill(0)
 }
 state(){
   const now=performance.now()
   if(!this.active)return 'off'
   if(!this.lastSample||now-this.lastSample>1200)return 'nosamples'
   if(this.zeroSince&&now-this.zeroSince>2500)return 'silent'
   if(this.clippedAt&&now-this.clippedAt<2500)return 'clipping'
   if(this.quietSince&&now-this.quietSince>10000)return 'quiet'
   return 'ok'
 }
 /** 16-bit audio since a performance.now() time, never from before the current generation. */
 slice(from,max=9){
   let start=this.total;for(const [t,n] of this.marks)if(t>=from){start=n-1600;break}
   start=Math.max(start,this.total-max*16000,this.total-RING,this.since||0,0)
   const n=this.total-start;if(n<8000)return null
   const pad=Math.max(4800,17600-n),out=new Int16Array(n+pad)
   for(let i=0;i<n;i++)out[i]=Math.max(-1,Math.min(1,this.ring[(start+i)%RING]))*32767
   return out
 }
}
/** One request at a time. A citation check always goes ahead of a background sweep. */
export class Verifier {
 constructor(done){this.done=done;this.wait=null;this.flight=null;this.times=[]}
 cancel(){this.wait=null;this.flight?.abort.abort();this.flight=null}
 push(job){if(this.wait?.id&&!job.id)return;if(this.wait?.id&&job.id)this.done({...this.wait,failed:true});this.wait=job;this.run()}
 async run(){
   if(this.flight||!this.wait)return
   const job=this.wait;this.wait=null
   const pcm=job.audio();if(!pcm){this.done({...job,failed:true});return this.run()}
   const flight=this.flight={abort:new AbortController()},timer=setTimeout(()=>flight.abort.abort(),4000)
   try{
     const r=await fetch('/verify',{method:'POST',headers:{'Content-Type':'audio/pcm'},body:pcm.buffer,signal:flight.abort.signal})
     if(!r.ok)throw Error(r.status)
     const x=await r.json();if(this.flight!==flight)return
     this.times.push(x.ms);if(this.times.length>50)this.times.shift()
     this.done({...job,text:x.text})
   }catch{if(this.flight===flight)this.done({...job,failed:true})}
   finally{clearTimeout(timer);if(this.flight===flight){this.flight=null;this.run()}}
 }
}
